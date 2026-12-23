window.plumbingScheduleShared = (() => {
  const STORAGE_KEY = 'itsm_form_plumbing_schedule';
  const DATE_KEY = 'itsm_form_plumbing_schedule:selected_date';
  const RECORDS_KEY = 'itsm_form_plumbing_schedule:records';
  const FORM_TYPE = 'plumbing_pm_schedule';
  const FORM_NAME = 'Plumbing PM Schedule';
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g,
    char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

  const MODULE_VERSION = 'plumbing-nonit-year-effective-structure-pass139';
  const recordMemoryCache = new Map();
  let currentDate = '';
  let currentLastUpdated = '';
  let currentSavedBy = '';
  let currentRecordFound = false;
  let currentMode = 'user';
  let loadSequence = 0;
  let plumbingStructureSnapshots = new Map();
  let plumbingStructureSignature = '';
  let plumbingStructureReady = false;
  let plumbingStructurePending = null;
  let plumbingStructureLastChecked = 0;
  let plumbingStructurePollingStarted = false;
  const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const WEEKLY_GROUP = [
  {
    article: 'Faucet and Valve Gates',
    intro: 'Check, inspect and repair of the following conditions:',
    tasks: [
    '1. Dripping on valves and spout',
    '2. Valve vibrates and is noisy when water is running',
    '3. Handle rotates without changing water flow',
    '4. Water leaks around and stem when the faucet or valve are open',
    '5. Slow flow of water from spout',
    '6. Mixing faucet leaks at joints between spout and faucet base'
    ]
  },
  {
    article: 'Water Closet',
    intro: 'Check, inspect and repair for the following conditions:',
    tasks: [
    '1. Water flows continuously',
    '2. Water closet will not flush',
    '3. Water closet tank leaks'
    ]
  },
  {
    article: 'Water Supply Testing',
    intro: 'Check, inspect and repair for the following conditions:',
    tasks: [
    '1. Leaks at piping due to deterioration of impact or puncture',
    '2. Leaks at piping due to twisting of pipes'
    ]
  },
  {
    article: 'Drains, Water and Vents',
    intro: 'Check, inspect and repair for the following conditions:',
    tasks: [
    '1. Water closet will drain due to stoppage in toilet bowl, trap, drains, waste, vents branch piping, stack or building drain',
    '2. Use a water ram or closet auger to remove the trap',
    'Runs a snake or drain cleaning machine through the drain'
    ]
  }
  ];
  const MONTHLY_GROUP = [
  {
    article: 'Tub, Lavatory, Shower or Sink Drain',
    intro: 'Check, inspect and repair for the following conditions:',
    tasks: [
    '1. Blockage at the stopper mechanism, fixture trap, drain, waste, vents branch piping.',
    '2. Remove stopper and inspect drain or foreign matter',
    'Use snake to clean the clogged branch piping'
    ]
  }
  ];

  // Keep the original worksheet structure as the fallback for legacy records.
  const PLUMBING_DEFAULT_STRUCTURE = JSON.parse(JSON.stringify({
    weekly: WEEKLY_GROUP,
    monthly: MONTHLY_GROUP
  }));

  // The old spreadsheet stores marks against positional keys. Capture their
  // original positions once, then retain those keys as rows are added/edited.
  const plumbingDefaultKeys = { weekly: new Map(), monthly: new Map() };
  Object.entries(PLUMBING_DEFAULT_STRUCTURE).forEach(([section, groups]) => {
    let legacyRow = 0;
    groups.forEach(group => {
      const key = String(group.article || '').trim().toLowerCase();
      const taskKeys = new Map();
      const introKey = String(legacyRow++);
      group.tasks.forEach(task => taskKeys.set(String(task).trim(), String(legacyRow++)));
      plumbingDefaultKeys[section].set(key, { introKey, taskKeys });
    });
  });

  function normalizePlumbingStructure(value) {
    const source = value && Array.isArray(value.weekly) &&
      Array.isArray(value.monthly) ? value : PLUMBING_DEFAULT_STRUCTURE;
    const result = { weekly: [], monthly: [] };
    ['weekly', 'monthly'].forEach(section => {
      result[section] = source[section].map((group, groupIndex) => {
        const article = String(group?.article || '').trim();
        const baseline = plumbingDefaultKeys[section].get(article.toLowerCase());
        const prefix = `plumbing_${section}_${groupIndex}`;
        const introStatusKey = String(group?.introStatusKey ??
          baseline?.introKey ?? `${prefix}_intro`);
        return {
          id: String(group?.id || prefix),
          article,
          intro: String(group?.intro || ''),
          introStatusKey,
          tasks: Array.isArray(group?.tasks) ? group.tasks
            .filter(task => typeof task === 'string' || (task && typeof task === 'object'))
            .map((task, taskIndex) => {
              const text = typeof task === 'string' ? task : String(task.text || '');
              const originalKey = baseline?.taskKeys.get(String(text).trim());
              const id = typeof task === 'object' && task?.id
                ? String(task.id) : (originalKey !== undefined
                    ? `plumbing_legacy_${section}_${originalKey}`
                    : `${prefix}_task_${taskIndex}`);
              return {
                id,
                text,
                statusRowKey: String(typeof task === 'object'
                  ? (task.statusRowKey ?? originalKey ?? id)
                  : (originalKey ?? id)),
                __deleted: task?.__deleted === true,
                __deletedAt: String(task?.__deletedAt || '')
              };
            }) : [],
          __deleted: group?.__deleted === true,
          __deletedAt: String(group?.__deletedAt || '')
        };
      });
    });
    return result;
  }

  function serializePlumbingStructure() {
    return JSON.parse(JSON.stringify({
      weekly: WEEKLY_GROUP,
      monthly: MONTHLY_GROUP
    }));
  }

  function restorePlumbingStructure(value) {
    const source = normalizePlumbingStructure(value);
    WEEKLY_GROUP.splice(0, WEEKLY_GROUP.length, ...source.weekly);
    MONTHLY_GROUP.splice(0, MONTHLY_GROUP.length, ...source.monthly);
    initializePlumbingLegacyRowKeys();
  }

  const plumbingLegacyRowKeys = new WeakMap();

  function initializePlumbingLegacyRowKeys() {
    [WEEKLY_GROUP, MONTHLY_GROUP].forEach(groupData => {
        (groupData || []).forEach(group => {
          const meta = {
            introKey: String(group?.introStatusKey || ''),
            taskKeys: []
          };
          (group?.tasks || []).forEach((task, taskIndex) => {
            meta.taskKeys[taskIndex] = String(task?.statusRowKey || task?.id || '');
          });

          plumbingLegacyRowKeys.set(
            group,
            meta
          );
        });
      });
  }

  restorePlumbingStructure(null);

  function isPlumbingStructureDeleted(item) {
    return !!(
      item &&
      typeof item === 'object' &&
      item.__deleted === true
    );
  }

  function getVisiblePlumbingGroups(groupData) {
    return Array.isArray(groupData)
      ? groupData.filter(group =>
          !isPlumbingStructureDeleted(group)
        )
      : [];
  }

  function getEffectivePlumbingStructure(year) {
    const selected = Number(year) || 0;
    let effective = null;
    plumbingStructureSnapshots.forEach(snapshot => {
      if (snapshot.year <= selected && (!effective || snapshot.year > effective.year)) {
        effective = snapshot;
      }
    });
    return effective;
  }

  function applyEffectivePlumbingStructure(state, period = getSelectedDate()) {
    if (!state) return state;
    const snapshot = getEffectivePlumbingStructure(String(period).slice(0, 4));
    const structure = snapshot?.structure || state.structure || PLUMBING_DEFAULT_STRUCTURE;
    state.structure = normalizePlumbingStructure(structure);
    return state;
  }

  async function refreshPlumbingStructureRecords(options = {}) {
    if (plumbingStructurePending) return plumbingStructurePending;
    if (!options.force && plumbingStructureReady &&
      Date.now() - plumbingStructureLastChecked < 5000) {
      return { success: true, changed: false };
    }
    const getter = typeof api !== 'undefined' ? (api.getSilent || api.get) : null;
    if (typeof getter !== 'function') {
      plumbingStructureReady = false;
      throw new Error('Plumbing structure database API is unavailable.');
    }
    plumbingStructurePending = (async () => {
      const result = await getter.call(api, 'getMaintenanceForms', [
        `&formType=${encodeURIComponent(FORM_TYPE)}`,
        '&role=structure', '&periodPrefix=STRUCTURE-', '&fresh=1',
        `&_=${Date.now()}`
      ].join(''));
      if (!result?.success || !Array.isArray(result.records)) {
        throw new Error(result?.message || result?.error ||
          'Unable to load Plumbing master structure.');
      }
      const next = new Map();
      result.records.forEach(record => {
        const match = /^STRUCTURE-(\d{4})$/.exec(String(record?.period || ''));
        const raw = record?.data?.data && typeof record.data.data === 'object'
          ? record.data.data : record?.data;
        const sections = raw?.plan;
        if (!match || !Array.isArray(sections) || sections.length !== 2) return;
        const weekly = sections.find(item => item?.section === 'weekly')?.groups;
        const monthly = sections.find(item => item?.section === 'monthly')?.groups;
        if (!Array.isArray(weekly) || !Array.isArray(monthly)) return;
        const year = Number(match[1]);
        next.set(year, {
          year,
          revision: Number(raw?.__structure_meta?.revision) || 0,
          structure: normalizePlumbingStructure({ weekly, monthly })
        });
      });
      const signature = JSON.stringify([...next].sort((a, b) => a[0] - b[0]));
      const changed = signature !== plumbingStructureSignature;
      plumbingStructureSnapshots = next;
      plumbingStructureSignature = signature;
      plumbingStructureReady = true;
      plumbingStructureLastChecked = Date.now();
      if (changed && options.rerender !== false &&
          document.querySelector('.plumbing-maintenance-shell')) {
        const state = collectState();
        applyEffectivePlumbingStructure(state, getSelectedDate());
        restorePlumbingStructure(state.structure);
        saveLocal(state);
        rerenderCurrentForm(currentMode);
      }
      if (changed && options.rerender !== false) {
        window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
          detail: { planId: 'plumbing_pm', formType: FORM_TYPE,
            source: 'plumbing-structure-remote' }
        }));
      }
      return { success: true, changed };
    })();
    try {
      return await plumbingStructurePending;
    } catch (error) {
      plumbingStructureReady = false;
      throw error;
    } finally {
      plumbingStructurePending = null;
    }
  }

  function ensurePlumbingStructurePolling() {
    if (plumbingStructurePollingStarted) return;
    plumbingStructurePollingStarted = true;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'hidden') return;
      refreshPlumbingStructureRecords({ force: true }).catch(error =>
        console.warn('[Plumbing] Structure refresh deferred:', error));
    };
    window.addEventListener('focus', refreshIfVisible);
    window.setInterval(refreshIfVisible, 30000);
  }

  function getNextPlumbingTaskId() {
    let max = 0;

    [WEEKLY_GROUP, MONTHLY_GROUP]
      .forEach(groupData => {
        (groupData || []).forEach(group => {
          (group?.tasks || []).forEach(task => {
            if (
              !task ||
              typeof task !== 'object'
            ) {
              return;
            }

            const match =
              String(task.id || '')
                .match(/^plumbing_task_(\d+)$/i);

            if (!match) return;

            max = Math.max(
              max,
              Number(match[1]) || 0
            );
          });
        });
      });

    return `plumbing_task_${String(max + 1).padStart(4, '0')}`;
  }

  function getPlumbingTaskText(task) {
    if (
      task &&
      typeof task === 'object'
    ) {
      return String(task.text || '');
    }

    return String(task || '');
  }

  function getVisiblePlumbingTaskEntries(group) {
    const entries = [];
    const legacy =
      plumbingLegacyRowKeys.get(group);

    if (
      group &&
      !isPlumbingStructureDeleted(group) &&
      String(group.intro || '').trim()
    ) {
      entries.push({
        __plumbingTaskType: 'intro',
        group,
        text:
          String(group.intro || ''),
        statusRowKey:
          legacy?.introKey ||
          String(group.introStatusKey || '')
      });
    }

    (group?.tasks || []).forEach(
      (task, taskIndex) => {
        if (
          task &&
          typeof task === 'object' &&
          isPlumbingStructureDeleted(task)
        ) {
          return;
        }

        const text =
          getPlumbingTaskText(task);

        if (!String(text).trim()) return;

        const legacyKey =
          legacy?.taskKeys?.[taskIndex] ||
          String(task?.statusRowKey || '');

        entries.push({
          __plumbingTaskType:
            task &&
            typeof task === 'object'
              ? 'task-object'
              : 'task-string',
          group,
          task,
          taskIndex,
          text,
          statusRowKey:
            legacyKey ||
            (
              task &&
              typeof task === 'object'
                ? String(task.id || '')
                : ''
            )
        });
      }
    );

    return entries;
  }

  function getPlumbingStructurePlan() {
    return [
      {
        article:
          'WEEKLY MAINTENANCE',
        groups:
          WEEKLY_GROUP
      },
      {
        article:
          'MONTHLY MAINTENANCE',
        groups:
          MONTHLY_GROUP
      }
    ];
  }

  function getPlumbingStructureAdapter() {
    return {
      getArticles(plan) {
        return Array.isArray(plan)
          ? plan
          : [];
      },

      getArticleLabel(article) {
        return String(
          article?.article || ''
        ).trim();
      },

      getComponents(article) {
        return getVisiblePlumbingGroups(
          article?.groups
        );
      },

      getComponentLabel(group) {
        return String(
          group?.article || ''
        ).trim();
      },

      setComponentLabel(group, value) {
        if (!group || !String(value || '').trim()) return false;
        group.article = String(value).trim();
        return true;
      },

      getSpecifics(group) {
        return [{
          __plumbingSpecificPlaceholder:
            true,
          group,
          name:
            'Maintenance Tasks'
        }];
      },

      getSpecificLabel(specific) {
        return String(
          specific?.name ||
          'Maintenance Tasks'
        );
      },

      getTasks(specific) {
        return getVisiblePlumbingTaskEntries(
          specific?.group || (specific?.tasks ? specific : null)
        );
      },

      getTaskLabel(entry) {
        return String(
          entry?.text || ''
        ).trim();
      },

      setTaskLabel(entry, value) {
        const text = String(value || '').trim();
        if (!entry?.group || !text) return false;
        if (entry.__plumbingTaskType === 'intro') {
          entry.group.intro = text;
        } else if (entry.__plumbingTaskType === 'task-object' && entry.task) {
          entry.task.text = text;
        } else if (entry.__plumbingTaskType === 'task-string' &&
                   Number.isInteger(Number(entry.taskIndex))) {
          // Preserve the old row index: status history is keyed to this slot.
          entry.group.tasks[Number(entry.taskIndex)] = text;
        } else {
          return false;
        }
        entry.text = text;
        return true;
      },

      addArticle() {
        return null;
      },

      addComponent(article, label) {
        if (
          !article ||
          !Array.isArray(article.groups)
        ) {
          return null;
        }

        if (article.groups.some(group => !isPlumbingStructureDeleted(group) &&
          String(group.article || '').trim().toLowerCase() ===
          String(label || '').trim().toLowerCase())) return null;

        const group = {
          id: `plumbing_group_${Date.now().toString(36)}`,
          article: label,
          intro: '',
          introStatusKey: `plumbing_intro_${Date.now().toString(36)}`,
          tasks: [],
          __deleted: false
        };

        article.groups.push(group);
        return group;
      },

      addSpecific() {
        return null;
      },

      addTask(specific, label) {
        const group =
          specific?.group || (specific?.tasks ? specific : null);

        if (
          !group ||
          !Array.isArray(group.tasks)
        ) {
          return null;
        }

        const task = {
          id:
            getNextPlumbingTaskId(),
          text: label,
          __deleted: false
        };

        task.statusRowKey = task.id;

        group.tasks.push(task);
        return task;
      },

      deleteArticle() {
        return false;
      },

      deleteComponent(group) {
        if (!group) return false;

        group.__deleted = true;
        group.__deletedAt =
          new Date().toISOString();

        return true;
      },

      deleteSpecific() {
        return false;
      },

      deleteTask(entry) {
        if (!entry) return false;

        if (
          entry.__plumbingTaskType ===
          'intro'
        ) {
          entry.group.intro = '';
          return true;
        }

        if (
          entry.__plumbingTaskType ===
          'task-object' &&
          entry.task
        ) {
          entry.task.__deleted = true;
          entry.task.__deletedAt =
            new Date().toISOString();

          return true;
        }

        if (
          entry.__plumbingTaskType ===
          'task-string' &&
          Array.isArray(
            entry.group?.tasks
          )
        ) {
          const index =
            Number(entry.taskIndex);

          if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >=
              entry.group.tasks.length
          ) {
            return false;
          }

          entry.group.tasks[index] = {
            id:
              getNextPlumbingTaskId(),
            text:
              String(
                entry.group.tasks[index] ||
                ''
              ),
            __deleted: true,
            __deletedAt:
              new Date().toISOString()
          };

          return true;
        }

        return false;
      }
    };
  }

  function registerPlumbingStructureManager() {
    if (
      typeof window === 'undefined' ||
      !window.nonITMaintenanceStructureManager
    ) {
      return false;
    }

    if (
      window.nonITMaintenanceStructureManager
        .hasPlan?.('plumbing_pm')
    ) {
      return true;
    }

    window.nonITMaintenanceStructureManager
      .registerPlan({
        id: 'plumbing_pm',
        label:
          'Plumbing System Maintenance Schedule',

        getPlan: () =>
          getPlumbingStructurePlan(),

        getMode: () =>
          currentMode,

        canManage: () =>
          currentMode === 'admin' && plumbingStructureReady &&
          Number(getSelectedDate().slice(0, 4)) >= 2026,

        /*
         * Plumbing's actual visible hierarchy is:
         * Article -> Task.
         *
         * The shared manager's "General Component"
         * selector represents the Plumbing Article.
         * A hidden virtual Specific level is used only
         * internally so Task selection remains compatible.
         */
        supportedTypes: [
          'general',
          'task'
        ],

        hierarchyLevels: ['article', 'general', 'task'],
        taskParentType: 'general',

        adapter:
          getPlumbingStructureAdapter(),

        persistStructure:
          persistPlumbingStructure,

        rerender: () => {
          const rendered =
            rerenderCurrentForm(
              currentMode
            );

          window.requestAnimationFrame(
            () => {
              bindScreenFit();
              fitScreenForm();
            }
          );

          return rendered;
        }
      });

    return true;
  }

  function getLocalISODate(date = new Date()) {
    const localDate = new Date(
    date.getTime() -
    (date.getTimezoneOffset() * 60000)
    );
    return localDate
    .toISOString()
    .slice(0, 10);
  }

  function getSelectedDate() {
    if (currentDate) {
      return currentDate;
    }
    currentDate = getLocalISODate();
    return currentDate;
  }

  function saveSelectedDate(date) {
    const value = String(date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return;
    }
    currentDate = value;
  }

  function getSelectedYear() {
    return String(
    new Date(
    getSelectedDate() + 'T00:00:00'
    ).getFullYear()
    );
  }

  function getRecordCache() {
    const records = {};
    recordMemoryCache.forEach((value, key) => {
      records[key] = value;
    });
    return records;
  }

  function getCachedRecord(date) {
    return recordMemoryCache.get(String(date || '').trim()) || null;
  }

  function setCachedRecord(
  date,
  state,
  lastUpdated = '',
  savedBy = ''
  ) {
    const period = String(date || '').trim();
    if (
    !period ||
    !state ||
    typeof state !== 'object' ||
    Array.isArray(state)
    ) {
      return;
    }
    recordMemoryCache.set(period, {
      data: JSON.parse(JSON.stringify(state)),
      lastUpdated: lastUpdated || new Date().toISOString(),
      savedBy: String(
      savedBy ||
      state?.__record_meta?.savedBy ||
      ''
      ).trim()
    });
  }

  function removeCachedRecord(date) {
    recordMemoryCache.delete(String(date || '').trim());
  }

  function clearCurrentState() {
    removeCachedRecord(getSelectedDate());
  }

  function formatRecordStatusDate(value) {
    if (!value) {
      return 'Not saved yet';
    }
    const parsed =
    new Date(value);
    if (
    Number.isNaN(
    parsed.getTime()
    )
    ) {
      return String(value);
    }
    return parsed.toLocaleString(
    'en-PH',
    {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }
    ).replace(',', ' ·');
  }

  function getCurrentSaverName() {
    const user =
    typeof window !== 'undefined'
    ? window.currentUser
    : null;
    return String(
    user?.name ||
    user?.fullName ||
    user?.full_name ||
    user?.displayName ||
    user?.username ||
    ''
    ).trim();
  }

  function publishPlumbingAuthoritativeRecord(
  period,
  value,
  lastUpdated = '',
  savedBy = '',
  result = null,
  source = 'plumbing-authoritative-save'
  ) {
    const cleanPeriod =
    String(period || getSelectedDate()).trim();
    const authoritativeRecord = {
      formType: FORM_TYPE,
      formName: FORM_NAME,
      role: 'shared',
      period: cleanPeriod,
      recordId: [
      FORM_TYPE,
      'shared',
      cleanPeriod
      ].join(':'),
      savedBy: String(savedBy || '').trim(),
      lastUpdated:
      lastUpdated ||
      new Date().toISOString(),
      data: JSON.parse(
      JSON.stringify(
      value || loadState()
      )
      )
    };
    const cloud =
    typeof window !== 'undefined' &&
    window.maintenanceCloud
    ? window.maintenanceCloud
    : (
    typeof maintenanceCloud !== 'undefined'
    ? maintenanceCloud
    : null
    );
    if (
    cloud &&
    typeof cloud._broadcastSavedRecord === 'function'
    ) {
      try {
        cloud._broadcastSavedRecord(
        authoritativeRecord,
        result || { success: true }
        );
      } catch (error) {
        console.warn(
        'Plumbing realtime broadcast failed:',
        error
        );
      }
    }
    try {
      window.dispatchEvent(
      new CustomEvent(
      'itsm:maintenance-refresh',
      {
        detail: {
          formType: FORM_TYPE,
          period: cleanPeriod,
          record: authoritativeRecord,
          source
        }
      }
      )
      );
    } catch (error) {}
    return authoritativeRecord;
  }

  function getSavedByFromRecord(
  result,
  state = null,
  cached = null
  ) {
    return String(
    result?.savedBy ||
    result?.saved_by ||
    result?.savedByName ||
    result?.saved_by_name ||
    result?.updatedBy ||
    result?.updated_by ||
    state?.__record_meta?.savedBy ||
    cached?.savedBy ||
    cached?.data?.__record_meta?.savedBy ||
    ''
    ).trim();
  }

  function formatRecordStatusLine(
  lastUpdated,
  savedBy = ''
  ) {
    if (!lastUpdated) {
      return 'Not saved yet';
    }
    const who =
    String(savedBy || '').trim();
    return `Last updated ${formatRecordStatusDate(lastUpdated)}${who ? ` by ${who}` : ''}`;
  }

  function normalizeLoadedState(state) {
    const next = {
      ...defaults(),
      weekly: {},
      monthly: {}
    };
    if (
    !state ||
    typeof state !== 'object' ||
    Array.isArray(state)
    ) {
      next.year =
      getSelectedYear();
      return next;
    }
    next.year =
    getSelectedYear();
    if (state.structure &&
        Array.isArray(state.structure.weekly) &&
        Array.isArray(state.structure.monthly)) {
      next.structure = JSON.parse(JSON.stringify(state.structure));
    }
    next.area=String(state.area??state.Area??'').trim();
    next.preparedBy =
    state.preparedBy ??
    next.preparedBy;
    next.preparedDesignation =
    state.preparedDesignation ??
    state.preparedRole ??
    state.preparedPosition ??
    state.preparedTitle ??
    next.preparedDesignation;
    next.approvedBy =
    state.approvedBy ??
    next.approvedBy;
    next.approvedDesignation =
    state.approvedDesignation ??
    state.approvedRole ??
    state.approvedPosition ??
    state.approvedTitle ??
    next.approvedDesignation;
    if (
    state.weekly &&
    typeof state.weekly === 'object'
    ) {
      Object.entries(
      state.weekly
      ).forEach(
      ([key, value]) => {
        next.weekly[key] =
        normalizeStatus(value);
      }
      );
    }
    if (
    state.monthly &&
    typeof state.monthly === 'object'
    ) {
      Object.entries(
      state.monthly
      ).forEach(
      ([key, value]) => {
        next.monthly[key] =
        normalizeStatus(value);
      }
      );
    }
    return next;
  }

  function renderDateRecordBar() {
    const selectedDate =
    getSelectedDate();
    const statusText =
    currentRecordFound
    ? formatRecordStatusLine(
    currentLastUpdated,
    currentSavedBy
    )
    : 'No saved record for this date';
    return `
    <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
    <div class="grid grid-cols-1 gap-3 bg-slate-50/70 p-4 md:grid-cols-[minmax(220px,400px)_1fr] md:items-center">
    <label class="block">
    <span class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
    Viewing Date
    </span>
    <div class="relative">
    <i class="fa-regular fa-calendar absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
    <input
    type="date"
    id="plumbing-pm-record-date"
    value="${selectedDate}"
    onchange="plumbingScheduleShared.loadDate(this.value, '${currentMode}')"
    class="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
    >
    </div>
    </label>
    <div class="rounded-lg border border-slate-200 bg-white px-4 py-3">
    <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">
    Record Status
    </p>
    <p
    id="plumbing-pm-record-status"
    class="mt-1 text-xs font-semibold ${currentRecordFound ? 'text-slate-700' : 'text-slate-500'}"
    >
    ${statusText}
    </p>
    </div>
    </div>
    </section>
    `;
  }

  function rerenderCurrentForm(
  mode = currentMode
  ) {
    const normalizedMode =
    mode === 'admin'
    ? 'admin'
    : 'user';
    const container =
    document.getElementById(
    normalizedMode === 'user'
    ? 'user-maintenance-mount-point'
    : 'maintenance-form-display'
    );
    if (!container) {
      return false;
    }

    const selector =
    document.getElementById(
    normalizedMode === 'user'
    ? 'user-maintenance-selector'
    : 'form-selector'
    );

    const activeValue =
    String(selector?.value || '').toLowerCase();

    if (
    selector &&
    activeValue &&
    !activeValue.includes('plumbing')
    ) {
      return false;
    }

    container.innerHTML =
    render(
    normalizedMode,
    {
      skipInitialize: true
    }
    );
    window.requestAnimationFrame(
    () => {
      bindScreenFit();
      fitScreenForm();
    }
    );

    return true;
  }

  function withTimeout(
  promise,
  timeoutMs = 12000
  ) {
    return Promise.race([
    promise,
    new Promise(
    (_, reject) => {
      window.setTimeout(
      () => {
        reject(
        new Error(
        'Plumbing Maintenance database request timed out.'
        )
        );
      },
      timeoutMs
      );
    }
    )
    ]);
  }

  function getPlumbingRecordPayload(record) {
    const raw = record?.data;
    if (
    raw?.data &&
    typeof raw.data === 'object' &&
    !Array.isArray(raw.data)
    ) {
      return raw.data;
    }
    return (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw)
    )
    ? raw
    : null;
  }

  function getPlumbingActivityCount(value) {
    const state = normalizeLoadedState(
    value?.data &&
    typeof value.data === 'object' &&
    !Array.isArray(value.data)
    ? value.data
    : value
    );
    let count = 0;
    Object.values(state.weekly || {}).forEach(status => {
      if (normalizeStatus(status)) count += 1;
    });
    Object.values(state.monthly || {}).forEach(status => {
      if (normalizeStatus(status)) count += 1;
    });
    return count;
  }

  function getPlumbingRecordUpdatedAt(record) {
    return String(
    record?.lastUpdated ||
    record?.last_updated ||
    record?.updatedAt ||
    record?.updated_at ||
    ''
    );
  }

  async function fetchPlumbingRecordFromDatabase(
  period
  ) {
    const role = 'shared';
    const selectedPeriod = String(period || '').trim();
    const selectedYear =
    /^\d{4}-\d{2}-\d{2}$/.test(selectedPeriod)
    ? selectedPeriod.slice(0, 4)
    : (
    /^\d{4}$/.test(selectedPeriod)
    ? selectedPeriod
    : getSelectedYear()
    );
    const getter =
    typeof api !== 'undefined' &&
    typeof api.getSilent === 'function'
    ? api.getSilent.bind(api)
    : (
    typeof api !== 'undefined' &&
    typeof api.get === 'function'
    ? api.get.bind(api)
    : null
    );
    if (!getter) {
      return {
        success: false,
        found: false,
        error: 'Plumbing Maintenance database API is unavailable.'
      };
    }
    try {
      const list = await withTimeout(
      getter(
      'getMaintenanceForms',
      [
      `&formType=${encodeURIComponent(FORM_TYPE)}`,
      `&role=${encodeURIComponent(role)}`,
      `&periodPrefix=${encodeURIComponent(selectedYear)}`,
      '&fresh=1',
      `&_=${Date.now()}`
      ].join('')
      ),
      15000
      );
      if (
      !list?.success ||
      !Array.isArray(list.records)
      ) {
        return {
          success: false,
          found: false,
          error:
          list?.error ||
          list?.message ||
          'Plumbing Maintenance database request failed.'
        };
      }
      const candidates = list.records
      .filter(record => {
        const formType = String(
        record?.formType ||
        record?.form_type ||
        ''
        ).trim();
        const recordRole = String(
        record?.role ||
        'shared'
        ).trim().toLowerCase();
        const recordPeriod = String(
        record?.period ||
        ''
        ).trim();
        return (
        formType === FORM_TYPE &&
        recordRole === 'shared' &&
        (
        recordPeriod === selectedYear ||
        recordPeriod.startsWith(selectedYear + '-')
        )
        );
      })
      .map(record => {
        const data = getPlumbingRecordPayload(record);
        return {
          record,
          data,
          period: String(record?.period || '').trim(),
          updatedAt: getPlumbingRecordUpdatedAt(record),
          activityCount:
          data &&
          typeof data === 'object'
          ? getPlumbingActivityCount(data)
          : 0
        };
      })
      .filter(item => (
      item.data &&
      typeof item.data === 'object' &&
      !Array.isArray(item.data)
      ))
      .sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
      );
      if (!candidates.length) {
        return {
          success: true,
          found: false,
          data: null,
          period: selectedPeriod,
          sourceSheet: 'Plumbing_Monitoring'
        };
      }
      /*
       * Signatory-only edits are valid authoritative changes.
       * Do not prefer an older snapshot merely because it contains
       * more maintenance activity. Prefer the newest exact-date
       * snapshot; otherwise use the newest valid snapshot in the year.
       */
      const exactPeriodCandidates = candidates.filter(
        item => item.period === selectedPeriod
      );

      const selected =
        exactPeriodCandidates[0] ||
        candidates[0];

      const selectionReason =
        exactPeriodCandidates.length
          ? 'newest-exact-period-record'
          : 'newest-valid-year-record';

const sourceRecord = selected.record;
      console.info(
      '[Plumbing] Dedicated database snapshot selected',
      {
        year: selectedYear,
        requestedPeriod: selectedPeriod,
        sourceSheet: String(
        sourceRecord?.sourceSheet ||
        'Plumbing_Monitoring'
        ),
        candidateCount: candidates.length,
        selectedPeriod: selected.period,
        selectedRecordId: String(
        sourceRecord?.recordId ||
        sourceRecord?.record_id ||
        ''
        ),
        selectedUpdatedAt: selected.updatedAt,
        activityCount: selected.activityCount,
  selectionReason
      }
      );
      return {
        success: true,
        found: true,
        recordId: String(
        sourceRecord?.recordId ||
        sourceRecord?.record_id ||
        [
        FORM_TYPE,
        role,
        selected.period
        ].join(':')
        ),
        logicalRecordId: [
        FORM_TYPE,
        role,
        selected.period
        ].join(':'),
        formType: FORM_TYPE,
        formName: String(
        sourceRecord?.formName ||
        sourceRecord?.form_name ||
        FORM_NAME
        ),
        role,
        period: selectedPeriod,
        sourcePeriod: selected.period,
        savedBy: String(
        sourceRecord?.savedBy ||
        sourceRecord?.saved_by ||
        ''
        ),
        savedByRole: String(
        sourceRecord?.savedByRole ||
        sourceRecord?.saved_by_role ||
        ''
        ),
        lastUpdated: selected.updatedAt,
        sourceSheet: String(
        sourceRecord?.sourceSheet ||
        'Plumbing_Monitoring'
        ),
        data: selected.data,
        source:
        selected.period === selectedYear
        ? 'plumbing-year-record'
        : 'plumbing-dated-history'
      };
    } catch (error) {
      return {
        success: false,
        found: false,
        error:
        error?.message ||
        'Plumbing Maintenance database request failed.'
      };
    }
  }

  async function loadDate(
  date,
  mode = currentMode,
  options = {}
  ) {
    const period =
    String(date || '').trim();
    if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
    period
    )
    ) {
      return;
    }
    currentMode =
    mode === 'admin'
    ? 'admin'
    : 'user';
    saveSelectedDate(period);
    const sequence =
    ++loadSequence;
    const status =
    document.getElementById(
    'plumbing-pm-record-status'
    );
    if (status) {
      status.textContent =
      'Loading record from database...';
      status.classList.remove(
      'text-red-600'
      );
      status.classList.add(
      'text-slate-500'
      );
    }
    let loadedState = null;
    let found = false;
    let lastUpdated = '';
    let savedBy = '';
    let loadError = '';
    try {
      const [result] = await Promise.all([
        fetchPlumbingRecordFromDatabase(period),
        refreshPlumbingStructureRecords({ force: true, rerender: false })
          .catch(error => {
            console.warn('[Plumbing] Master structure refresh deferred:', error);
          })
      ]);
      if (
      sequence !== loadSequence
      ) {
        return;
      }
      if (
      result?.success &&
      result?.found &&
      result?.data &&
      typeof result.data === 'object'
      ) {
        loadedState = (
        result.data.data &&
        typeof result.data.data === 'object' &&
        !Array.isArray(
        result.data.data
        )
        )
        ? result.data.data
        : result.data;
        found = true;
        lastUpdated =
        result.lastUpdated ||
        result.updated_at ||
        result.updatedAt ||
        '';
        savedBy =
        getSavedByFromRecord(
        result,
        loadedState
        );
      } else if (
      result?.success &&
      !result?.found
      ) {
        found = false;
        removeCachedRecord(
        period
        );
      } else {
        loadError =
        result?.error ||
        result?.message ||
        'The database did not return a valid Plumbing Maintenance response.';
      }
    } catch (error) {
      console.error(
      'Plumbing Maintenance database load failed:',
      error
      );
      loadError =
      error?.message ||
      'Unable to load Plumbing Maintenance from the database.';
    }
    if (
    !loadedState &&
    loadError
    ) {
      const cached =
      getCachedRecord(period);
      if (
      cached?.data &&
      typeof cached.data === 'object'
      ) {
        loadedState =
        cached.data;
        found = true;
        lastUpdated =
        cached.lastUpdated ||
        '';
        savedBy =
        getSavedByFromRecord(
        null,
        loadedState,
        cached
        );
      }
    }
    if (loadedState) {
      loadedState =
      normalizeLoadedState(
      loadedState
      );
      applyEffectivePlumbingStructure(loadedState, period);
      restorePlumbingStructure(loadedState.structure);
      loadedState.year =
      getSelectedYear();
      saveLocal(
      loadedState
      );
      setCachedRecord(
      period,
      loadedState,
      lastUpdated,
      savedBy
      );
    } else {
      clearCurrentState();
      // No authoritative record: show the established default worksheet.
      const emptyState = applyEffectivePlumbingStructure(defaults(), period);
      restorePlumbingStructure(emptyState.structure);
      saveLocal(emptyState);
    }
    currentRecordFound =
    found;
    currentLastUpdated =
    lastUpdated;
    currentSavedBy =
    savedBy;
    if (
    sequence !== loadSequence
    ) {
      return;
    }
    if (
    options.rerender !== false
    ) {
      rerenderCurrentForm(
      currentMode
      );
    }
    window.requestAnimationFrame(
    () => {
      const refreshedStatus =
      document.getElementById(
      'plumbing-pm-record-status'
      );
      if (!refreshedStatus) {
        return;
      }
      refreshedStatus.classList.remove(
      'text-red-600',
      'text-slate-500'
      );
      if (found) {
        refreshedStatus.textContent =
        formatRecordStatusLine(
        lastUpdated,
        savedBy
        );
        refreshedStatus.classList.add(
        'text-slate-700'
        );
        return;
      }
      if (loadError) {
        refreshedStatus.textContent =
        'Database unavailable. No record was loaded.';
        refreshedStatus.classList.add(
        'text-red-600'
        );
        return;
      }
      refreshedStatus.textContent =
      'No saved record for this date';
      refreshedStatus.classList.add(
      'text-slate-500'
      );
    }
    );
  }

  async function refreshCurrentDateFromDatabase(
  mode = currentMode
  ) {
    await loadDate(
    getSelectedDate(),
    mode,
    {
      force: true,
      rerender: true
    }
    );
    return true;
  }

  function initialize(
  mode = currentMode
  ) {
    currentMode =
    mode === 'admin'
    ? 'admin'
    : 'user';
    const period =
    getSelectedDate();
    window.setTimeout(
    () => {
      loadDate(
      period,
      currentMode,
      {
        force: true,
        rerender: true
      }
      );
    },
    0
    );
  }

  function currentYear() {
    return getSelectedYear();
  }

  function defaults() {
    return {
      year: currentYear(),
      area:'',
      weekly: {},
      monthly: {},
      structure: JSON.parse(JSON.stringify(PLUMBING_DEFAULT_STRUCTURE)),
      preparedBy: 'LAURENCE R. ARIMADO',
      preparedDesignation: 'IT Focal',
      approvedBy: 'MARIA BELLBA B. ATIENZA',
      approvedDesignation: 'Supervising TESDS'
    };
  }

  function loadState() {
    const period =
    getSelectedDate();
    const cached =
    getCachedRecord(period);
    if (
    cached?.data &&
    typeof cached.data === 'object'
    ) {
      return applyEffectivePlumbingStructure(normalizeLoadedState(
      cached.data
      ), period);
    }
    return applyEffectivePlumbingStructure(defaults(), period);
  }

  function saveLocal(state) {
    const normalized =
    normalizeLoadedState(state);
    normalized.year =
    getSelectedYear();
    setCachedRecord(
    getSelectedDate(),
    normalized,
    currentLastUpdated,
    currentSavedBy ||
    normalized?.__record_meta?.savedBy ||
    ''
    );
    return normalized;
  }

  function normalizeStatus(value) {
    if (value === true) return 'checked';
    const normalized = String(value || '').trim().toLowerCase();
    if (['checked', 'check', '✓', 'yes', 'done', 'true'].includes(normalized)) return 'checked';
    if (['x', 'no', 'not inspected', 'not monitored', 'not accomplished'].includes(normalized)) return 'x';
    return '';
  }

  function statusSymbol(value) {
    const status = normalizeStatus(value);
    if (status === 'checked') return '✓';
    if (status === 'x') return 'X';
    return '';
  }

  function statusKey(group, rowIndex, monthIndex) {
    return `${group}:${rowIndex}:${monthIndex}`;
  }

  function renderStatusCell(group, rowIndex, monthIndex, value) {
    const status = normalizeStatus(value);
    return `
    <td class="plumbing-status-cell"
    onclick="plumbingScheduleShared.cycleStatus(this)"
    title="Click to cycle: blank → ✓ → X → blank">
    <input type="hidden"
    class="plumbing-status-value"
    data-group="${group}"
    data-row="${rowIndex}"
    data-month="${monthIndex}"
    value="${status}">
    <span class="plumbing-status-symbol ${status === 'x' ? 'is-x' : ''}">${statusSymbol(status)}</span>
    </td>
    `;
  }

  function cycleStatus(cell) {
    const input = cell?.querySelector('.plumbing-status-value');
    const symbol = cell?.querySelector('.plumbing-status-symbol');
    if (!input || !symbol) return;
    const current = normalizeStatus(input.value);
    const next = current === '' ? 'checked' : (current === 'checked' ? 'x' : '');
    input.value = next;
    symbol.textContent = statusSymbol(next);
    symbol.classList.toggle('is-x', next === 'x');
    cell.classList.toggle('is-checked', next === 'checked');
    cell.classList.toggle('is-x', next === 'x');
    scheduleAutoSave();
  }

  function buildWeeklyLabels(year) {
    return MONTHS.map(month => `Every weekend of ${month} ${year}`);
  }

  function buildMonthlyLabels(year) {
    return MONTHS.map((month, index) => {
      const date = new Date(Number(year), index, 2);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric'
      });
    });
  }

  function flattenRows(groupData) {
    const rows = [];

    getVisiblePlumbingGroups(groupData)
      .forEach(group => {
        const entries =
          getVisiblePlumbingTaskEntries(
            group
          );

        if (!entries.length) return;

        entries.forEach(
          (entry, entryIndex) => {
            rows.push({
              article:
                String(
                  group.article || ''
                ),
              task:
                String(
                  entry.text || ''
                ),
              articleRowspan:
                entryIndex === 0
                  ? entries.length
                  : 0,
              first:
                entryIndex === 0,
              statusRowKey:
                String(
                  entry.statusRowKey ||
                  entry?.task?.id ||
                  ''
                ),
              sourceEntry:
                entry
            });
          }
        );
      });

    return rows;
  }

  function renderRows(groupName, groupData, stateGroup) {
    const rows =
      flattenRows(groupData);

    return rows.map(row => `
    <tr>
    ${row.first ? `<td class="plumbing-article" rowspan="${row.articleRowspan}">${escapeHtml(row.article)}</td>` : ''}
    <td class="plumbing-task">${escapeHtml(row.task)}</td>
    ${MONTHS.map((_, monthIndex) =>
      renderStatusCell(
        groupName,
        row.statusRowKey,
        monthIndex,
        stateGroup?.[
          statusKey(
            groupName,
            row.statusRowKey,
            monthIndex
          )
        ] || ''
      )
      ).join('')}
    </tr>
    `).join('');
  }

  function collectState() {
    const state = loadState();
    state.weekly = {};
    state.monthly = {};
    state.structure = serializePlumbingStructure();
    state.year=document.getElementById('plumbing-year')?.value||currentYear();
    state.area=String(document.getElementById('plumbing-area')?.value||'').trim();
    state.preparedBy=String(document.getElementById('plumbing-prepared-by')?.value||state.preparedBy||'LAURENCE R. ARIMADO').trim();
    state.preparedDesignation=String(document.getElementById('plumbing-prepared-designation')?.value||state.preparedDesignation||'IT Focal').trim();
    state.approvedBy=String(document.getElementById('plumbing-approved-by')?.value||state.approvedBy||'MARIA BELLBA B. ATIENZA').trim();
    state.approvedDesignation=String(document.getElementById('plumbing-approved-designation')?.value||state.approvedDesignation||'Supervising TESDS').trim();
    document.querySelectorAll('.plumbing-status-value').forEach(input => {
      const group = input.dataset.group;
      const row = input.dataset.row;
      const month = input.dataset.month;
      const key = statusKey(group, row, month);
      if (group === 'weekly') {
        state.weekly[key] = normalizeStatus(input.value);
      } else if (group === 'monthly') {
        state.monthly[key] = normalizeStatus(input.value);
      }
    });
    return state;
  }

  async function persistPlumbingStructureLegacy() {
    // Structure and monitoring marks must be committed in the same form record.
    const updated = collectState();
    saveLocal(updated);
    const result = await save();
    if (!result?.success) {
      throw new Error(result?.error || 'Plumbing structure was not saved to the maintenance database.');
    }
    return true;
  }

  async function persistPlumbingStructure({ plan } = {}) {
    if (!Array.isArray(plan) || plan.length !== 2) {
      throw new Error('Plumbing master structure is unavailable.');
    }
    if (!plumbingStructureReady) {
      throw new Error('Plumbing master structure is still loading. Please try again.');
    }
    if (typeof api === 'undefined' || typeof api.post !== 'function') {
      throw new Error('Plumbing structure database API is unavailable.');
    }
    const period = getSelectedDate();
    const effectiveYear = Number(period.slice(0, 4));
    if (!Number.isInteger(effectiveYear) || effectiveYear < 2026) {
      throw new Error('Plumbing structures before 2026 cannot be edited.');
    }
    const structure = normalizePlumbingStructure(serializePlumbingStructure());
    const expectedRevision = Number(plumbingStructureSnapshots.get(effectiveYear)?.revision) || 0;
    const savedBy = getCurrentSaverName() || 'Admin / IT Focal';
    const structurePeriod = `STRUCTURE-${effectiveYear}`;
    let result;
    try {
      result = await api.post('saveMaintenanceForm', {
        form_type: FORM_TYPE,
        formType: FORM_TYPE,
        form_name: FORM_NAME,
        formName: FORM_NAME,
        role: 'structure',
        period: structurePeriod,
        recordId: [FORM_TYPE, 'structure', structurePeriod].join(':'),
        saved_by: savedBy,
        savedBy,
        saved_by_role: window.currentUser?.role || 'IT Focal',
        expectedStructureRevision: expectedRevision,
        data: {
          effectiveYear,
          plan: [
            { section: 'weekly', article: 'WEEKLY MAINTENANCE', groups: structure.weekly },
            { section: 'monthly', article: 'MONTHLY MAINTENANCE', groups: structure.monthly }
          ],
          __structure_meta: {
            revision: expectedRevision,
            effectiveYear,
            savedBy,
            savedAt: new Date().toISOString()
          }
        }
      });
    } catch (error) {
      await refreshPlumbingStructureRecords({ force: true, rerender: false }).catch(() => {});
      throw error;
    }
    if (!result?.success) {
      await refreshPlumbingStructureRecords({ force: true, rerender: false }).catch(() => {});
      throw new Error(result?.message || result?.error ||
        'The Plumbing master structure was not saved.');
    }
    const revision = Number(result.structureRevision) || expectedRevision + 1;
    plumbingStructureSnapshots.set(effectiveYear, {
      year: effectiveYear,
      revision,
      structure: JSON.parse(JSON.stringify(structure))
    });
    plumbingStructureSignature = JSON.stringify(
      [...plumbingStructureSnapshots].sort((a, b) => a[0] - b[0]));
    plumbingStructureReady = true;
    plumbingStructureLastChecked = Date.now();
    const state = collectState();
    applyEffectivePlumbingStructure(state, period);
    restorePlumbingStructure(state.structure);
    saveLocal(state);
    window.dispatchEvent(new CustomEvent('itsm:maintenance-structure-changed', {
      detail: { planId: 'plumbing_pm', formType: FORM_TYPE,
        effectiveYear, revision, source: 'plumbing-structure-save' }
    }));
    window.dispatchEvent(new CustomEvent('itsm:maintenance-refresh', {
      detail: { formType: FORM_TYPE, period, source: 'plumbing-structure-save' }
    }));
    return result;
  }

  function scheduleAutoSave() {
    const period = getSelectedDate();
    const state = collectState();
    api.scheduleMaintenanceAutosave(FORM_TYPE, period, async () => {
      const savedBy =
      getCurrentSaverName() ||
      currentSavedBy ||
      'System User';
      const savedAt =
      new Date().toISOString();
      state.year =
      period.slice(0, 4);
      state.__record_meta = {
        ...(state.__record_meta && typeof state.__record_meta === 'object'
        ? state.__record_meta
        : {}),
        savedBy,
        savedAt
      };
      try {
        if (
        typeof api === 'undefined' ||
        typeof api.post !== 'function'
        ) {
          throw new Error(
          'Plumbing Maintenance database API is unavailable.'
          );
        }
        const result = await api.post(
        'saveMaintenanceForm',
        {
          form_type: FORM_TYPE,
          formType: FORM_TYPE,
          form_name: FORM_NAME,
          formName: FORM_NAME,
          role: 'shared',
          period,
          recordId: [
          FORM_TYPE,
          'shared',
          period
          ].join(':'),
          saved_by: savedBy,
          savedBy,
          editBasis: getCachedRecord(period)?.data,
          maintenanceEditSource: 'editor',
          data: state
        }
        );
        if (!result?.success) {
          throw new Error(
          result?.error ||
          result?.message ||
          'Plumbing Maintenance autosave failed.'
          );
        }
        if (period !== getSelectedDate() || api.hasLaterMaintenanceEditorSave(FORM_TYPE, period)) {
            setCachedRecord(period, state, result.lastUpdated, savedBy);
            return;
        }
        currentRecordFound = true;
        currentLastUpdated =
        result.lastUpdated ||
        result.updated_at ||
        result.updatedAt ||
        savedAt;
        currentSavedBy =
        getSavedByFromRecord(
        result,
        state
        ) || savedBy;
        state.__record_meta = {
          ...(state.__record_meta || {}),
          savedBy: currentSavedBy,
          savedAt: currentLastUpdated
        };
        saveLocal(state);
        setCachedRecord(
        period,
        state,
        currentLastUpdated,
        currentSavedBy
        );
        const status =
        document.getElementById(
        'plumbing-pm-record-status'
        );
        if (status) {
          status.textContent =
          formatRecordStatusLine(
          currentLastUpdated,
          currentSavedBy
          );
          status.classList.remove(
          'text-slate-500',
          'text-red-600'
          );
          status.classList.add(
          'text-slate-700'
          );
        }
        publishPlumbingAuthoritativeRecord(
        period,
        state,
        currentLastUpdated,
        currentSavedBy,
        result,
        'plumbing-authoritative-autosave'
        );
      } catch (error) {
        console.error(
        'Plumbing Maintenance dedicated-sheet autosave failed:',
        error
        );
      }
    }, 500);
    return {
      success: true,
      scheduled: true,
      mode: 'direct-api-dedicated-sheet',
      delayMs: 500
    };
  }

  async function save() {
    const state = collectState();
    const period = getSelectedDate();
    const savedBy =
    getCurrentSaverName() ||
    currentSavedBy ||
    'System User';
    const saveStartedAt =
    new Date().toISOString();
    state.year =
    getSelectedYear();
    state.__record_meta = {
      ...(state.__record_meta && typeof state.__record_meta === 'object'
      ? state.__record_meta
      : {}),
      savedBy,
      savedAt: saveStartedAt
    };
    if (
    typeof api === 'undefined' ||
    typeof api.post !== 'function'
    ) {
      return {
        success: false,
        synced: false,
        error: 'Plumbing Maintenance database API is unavailable.'
      };
    }
    const result = await api.post(
    'saveMaintenanceForm',
    {
      form_type: FORM_TYPE,
      formType: FORM_TYPE,
      form_name: FORM_NAME,
      formName: FORM_NAME,
      role: 'shared',
      period,
      recordId: [
      FORM_TYPE,
      'shared',
      period
      ].join(':'),
      saved_by: savedBy,
      savedBy,
      editBasis: getCachedRecord(period)?.data,
      maintenanceEditSource: 'editor',
      data: state
    }
    );
    if (result?.success) {
      currentRecordFound = true;
      currentLastUpdated =
      result.lastUpdated ||
      result.updated_at ||
      result.updatedAt ||
      saveStartedAt;
      currentSavedBy =
      getSavedByFromRecord(
      result,
      state
      ) || savedBy;
      state.__record_meta = {
        ...(state.__record_meta || {}),
        savedBy: currentSavedBy,
        savedAt: currentLastUpdated
      };
      saveLocal(state);
      setCachedRecord(
      period,
      state,
      currentLastUpdated,
      currentSavedBy
      );
      const status =
      document.getElementById(
      'plumbing-pm-record-status'
      );
      if (status) {
        status.textContent =
        formatRecordStatusLine(
        currentLastUpdated,
        currentSavedBy
        );
        status.classList.remove(
        'text-slate-500',
        'text-red-600'
        );
        status.classList.add(
        'text-slate-700'
        );
      }
      publishPlumbingAuthoritativeRecord(
      period,
      state,
      currentLastUpdated,
      currentSavedBy,
      result,
      'plumbing-authoritative-save'
      );
    }
    return result;
  }

  function fitScreenForm() {
    const host = document.querySelector('[data-plumbing-fit-host]');
    const sheet = document.querySelector('[data-plumbing-fit-sheet]');
    const table = sheet?.querySelector('.plumbing-table');
    if (!host || !sheet || !table) return;
    sheet.style.zoom = '1';
    sheet.style.width = '100%';
    const availableWidth = Math.max(320, host.clientWidth - 2);
    const naturalWidth = Math.max(table.scrollWidth, sheet.scrollWidth, 1);
    let scale = Math.min(1, availableWidth / naturalWidth);
    if (window.innerWidth >= 900) {
      scale = Math.max(scale, 0.72);
    } else {
      scale = 1;
    }
    sheet.style.zoom = String(scale);
    sheet.style.width = scale < 1 ? `${100 / scale}%` : '100%';
  }

  function bindScreenFit() {
    if (window.__plumbingFitHandler) {
      window.removeEventListener('resize', window.__plumbingFitHandler);
    }
    window.__plumbingFitHandler = () => {
      window.requestAnimationFrame(() => fitScreenForm());
    };
    window.addEventListener('resize', window.__plumbingFitHandler);
  }

  function render(mode = 'user', options = {}) {
    currentMode =
    mode === 'admin'
    ? 'admin'
    : 'user';
    const state = loadState();
    const year = state.year || currentYear();
    const weeklyLabels = buildWeeklyLabels(year);
    const monthlyLabels = buildMonthlyLabels(year);
    const isAdmin = currentMode === 'admin';
    if (!options.skipInitialize) {
      initialize(currentMode);
    }
    return `
    <div class="plumbing-maintenance-shell space-y-5">
    <section class="rounded-xl border border-slate-200 bg-white shadow-sm no-print">
    <div class="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
    <div class="min-w-0">
    <div class="mb-1 flex flex-wrap items-center gap-2">
    <span class="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-cyan-700">
    <i class="fa-solid fa-faucet-drip"></i>
    Plumbing Maintenance
    </span>
    <span class="inline-flex items-center gap-1.5 rounded-full border ${isAdmin ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-violet-200 bg-violet-50 text-violet-700'} px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
    <i class="fa-solid ${isAdmin ? 'fa-user-shield' : 'fa-user-check'}"></i>
    ${isAdmin ? 'Admin / IT Focal' : 'User'}
    </span>
    </div>
    <h3 class="text-lg font-bold text-slate-900">Plumbing System Maintenance Schedule</h3>
    <p class="mt-1 text-xs leading-5 text-slate-500">
    Monitor weekly and monthly plumbing inspection activities across all twelve months of the selected year.
    </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
    ${
      isAdmin &&
      window.nonITMaintenanceStructureManager
        ? window.nonITMaintenanceStructureManager.renderButtons('plumbing_pm')
        : ''
    }
    <button type="button"
    data-maintenance-print
    onclick="plumbingScheduleShared.printForm()"
    class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800">
    <i class="fa-solid fa-print"></i>
    Print A4
    </button>
    </div>
    </div>
    </section>
    ${renderDateRecordBar()}
    <section class="grid grid-cols-1 gap-3 lg:grid-cols-3 no-print">
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div class="flex items-start gap-3">
    <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
    <i class="fa-solid fa-check-double"></i>
    </div>
    <div>
    <p class="text-xs font-bold text-slate-800">Status Cycle</p>
    <p class="mt-1 text-xs leading-5 text-slate-500">
    Click a schedule cell to cycle
    <strong class="text-slate-700">blank → ✓ → X → blank</strong>.
    </p>
    </div>
    </div>
    </div>
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div class="flex items-start gap-3">
    <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-600">
    <i class="fa-solid fa-calendar-week"></i>
    </div>
    <div>
    <p class="text-xs font-bold text-slate-800">Weekly & Monthly</p>
    <p class="mt-1 text-xs leading-5 text-slate-500">
    Weekly checks cover faucets, water closets, water supply and drains; monthly checks cover fixture drains.
    </p>
    </div>
    </div>
    </div>
    <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div class="flex items-start gap-3">
    <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
    <i class="fa-solid fa-calendar"></i>
    </div>
    <div>
    <p class="text-xs font-bold text-slate-800">Schedule Year</p>
    <p class="mt-1 text-xs leading-5 text-slate-500">
    Changing the year rebuilds the weekly and monthly schedule labels automatically.
    </p>
    </div>
    </div>
    </div>
    </section>
    <style>
    .plumbing-form {
      color: #111827;
    }
    [data-plumbing-fit-host] {
      overflow-x: auto;
      overflow-y: hidden;
    }
    [data-plumbing-fit-sheet] {
      transform-origin: top left;
    }
    .plumbing-sheet {
      min-width: 1280px;
      margin: 0 auto;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11px;
      background: #fff;
    }
    .plumbing-header {
      text-align: center;
      line-height: 1.25;
      margin-bottom: 18px;
    }
    .plumbing-title {
      margin-top: 18px;
      font-size: 16px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .plumbing-year-line {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
    }
    .plumbing-year-line input {
      width:90px;
      text-align: center;
      border: 0;
      border-bottom: 1px solid #64748b;
      outline: none;
      font-weight: 700;
      background: transparent;
    }
    \\#plumbing-area{width:220px;}
    .plumbing-year-line input:hover,
    .plumbing-year-line input:focus {
      background: #eff6ff;
      border-bottom-color: #2563eb;
    }
    .plumbing-print-area{min-width:45mm;}
    .plumbing-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .plumbing-table th,
    .plumbing-table td {
      border: 1px solid #cbd5e1;
      padding: 4px 5px;
      vertical-align: middle;
    }
    .plumbing-table th {
      background: #f8fafc;
      color: #475569;
      font-weight: 800;
      text-align: center;
    }
    .plumbing-table tbody tr:hover > td {
      background-color: #f8fafc;
    }
    .plumbing-article {
      width: 165px;
      vertical-align: top !important;
      padding-top: 7px !important;
      font-weight: 700;
      color: #334155;
    }
    .plumbing-task {
      width: 430px;
      white-space: normal;
      overflow-wrap: anywhere;
      color: #334155;
    }
    .plumbing-frequency-heading {
      height: 52px;
      font-size: 11px;
      letter-spacing: .03em;
      text-transform: uppercase;
    }
    .plumbing-month-label {
      width: 78px;
      min-width: 78px;
      height: 118px;
      padding: 4px !important;
      vertical-align: middle !important;
      text-align: center;
      line-height: 1.3;
      font-weight: 600 !important;
      color: #475569;
    }
    .plumbing-monthly-label {
      height: 62px;
    }
    .plumbing-status-cell {
      height: 34px;
      text-align: center;
      cursor: pointer;
      user-select: none;
      transition: background-color .15s ease, box-shadow .15s ease;
    }
    .plumbing-status-cell:hover {
      background: #eff6ff !important;
      box-shadow: inset 0 0 0 1px #bfdbfe;
    }
    .plumbing-status-cell.is-checked {
      background: #ecfdf5 !important;
    }
    .plumbing-status-cell.is-x {
      background: #fef2f2 !important;
    }
    .plumbing-status-value {
      display: none !important;
    }
    .plumbing-status-symbol {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 20px;
      min-height: 20px;
      font-size: 18px;
      font-weight: 800;
      line-height: 1;
      color: #047857;
    }
    .plumbing-status-symbol.is-x {
      font-size: 16px;
      color: #b91c1c;
    }
    .plumbing-legend {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      margin-top: 14px;
      padding: 0 4px;
      font-size: 10px;
      color: #64748b;
    }
    .plumbing-signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 70px;
      margin-top: 46px;
      padding: 0 40px 28px;
      font-size: 12px;
    }
    .plumbing-signature {
      text-align: center;
    }
    .plumbing-signature-label {
      text-align: left;
      margin-bottom: 30px;
      color: #64748b;
      font-size: 10px;
      font-weight: 700;
    }
    .plumbing-signature-name {
      border-bottom: 1px solid #64748b;
      font-weight: 700;
      padding-bottom: 3px;
    }
    .plumbing-signatory-input{transition:background-color .15s ease,box-shadow .15s ease}
    .plumbing-signatory-input:hover{background:#f8fafc!important}
    .plumbing-signatory-input:focus{background:#fef9c3!important;box-shadow:inset 0 0 0 1px #fde68a}
    .plumbing-signature-role {
      margin-top: 3px;
      font-style: italic;
      color: #64748b;
    }
    .plumbing-signatory-designation{
      cursor:text!important;
      pointer-events:auto!important;
      font-size:11px;
      padding-bottom:2px;
    }
    @media (max-width: 899px) {
      [data-plumbing-fit-sheet] {
        width: max-content !important;
        zoom: 1 !important;
      }
    }
    @media print {
      @page {
        size: A4 landscape;
        margin: 7mm;
      }
      .plumbing-status-cell,
      .plumbing-status-cell.is-checked,
      .plumbing-status-cell.is-x {
        background: transparent !important;
        box-shadow: none !important;
      }
      .plumbing-status-symbol,
      .plumbing-status-symbol.is-x {
        color: #000 !important;
      }
    }
    </style>
    <section class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm plumbing-form" data-plumbing-fit-host>
    <div class="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 no-print sm:flex-row sm:items-center sm:justify-between">
    <div>
    <p class="text-xs font-bold text-slate-800">Plumbing Maintenance Worksheet</p>
    <p class="mt-0.5 text-[11px] text-slate-500">
    The worksheet automatically fits the desktop content area. Horizontal scrolling remains available on smaller screens.
    </p>
    </div>
    <div class="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
    <i class="fa-solid fa-table-columns"></i>
    Dedicated maintenance form
    </div>
    </div>
    <div class="plumbing-sheet" id="plumbing-print-area" data-plumbing-fit-sheet>
    <div class="plumbing-header px-4 pb-4 pt-6">
    <div class="text-xs text-slate-600">Republic of the Philippines</div>
    <div class="text-xs font-bold uppercase text-slate-900">TECHNICAL EDUCATION SKILLS DEVELOPMENT AUTHORITY</div>
    <div class="text-[10px] text-slate-500">Regional Office No. 5, Regional Center, Rawis, Legazpi City</div>
    <div class="plumbing-title text-slate-900">PLUMBING SYSTEM MAINTENANCE SCHEDULE</div>
    <div class="plumbing-year-line">
    <span class="text-[10px] font-bold uppercase text-slate-500">FOR THE YEAR</span>
    <input id="plumbing-year" type="number" min="2000" max="2100" value="${year}" onchange="plumbingScheduleShared.reloadForYear(this.value)">
    <span class="text-[10px] font-bold uppercase text-slate-500">AREA:</span>
    <input id="plumbing-area" type="text" value="${String(state.area||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}" placeholder="Enter area" onchange="plumbingScheduleShared.scheduleAutoSave()">
  </div>
  </div>
  <div class="overflow-x-auto">
  <table class="plumbing-table">
  <thead>
  <tr>
  <th style="width:165px;">ARTICLES</th>
  <th style="width:430px;">TASK</th>
  <th colspan="12" class="plumbing-frequency-heading">FREQUENCY (Weekly)</th>
  </tr>
  <tr>
  <th></th>
  <th></th>
  ${weeklyLabels.map(label => `<th class="plumbing-month-label">${label}</th>`).join('')}
  </tr>
  </thead>
  <tbody>
  ${renderRows('weekly', WEEKLY_GROUP, state.weekly)}
  <tr>
  <th colspan="2"></th>
  <th colspan="12" class="plumbing-frequency-heading">FREQUENCY (Monthly)</th>
  </tr>
  <tr>
  <th></th>
  <th></th>
  ${monthlyLabels.map(label => `<th class="plumbing-month-label plumbing-monthly-label">${label}</th>`).join('')}
  </tr>
  ${renderRows('monthly', MONTHLY_GROUP, state.monthly)}
  </tbody>
  </table>
  </div>
  <div class="plumbing-legend">
  <span><strong class="text-emerald-700">✓</strong> = Accomplished / Inspected / Monitored</span>
  <span><strong class="text-red-700">X</strong> = Not Accomplished / Not Inspected / Not Monitored</span>
  <span>Click a schedule cell to cycle: blank → ✓ → X → blank</span>
  </div>
  <div class="plumbing-signatures">
  <div class="plumbing-signature">
  <div class="plumbing-signature-label">Prepared By:</div>
  <input id="plumbing-prepared-by" type="text"
         value="${String(state.preparedBy||'LAURENCE R. ARIMADO').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
         oninput="plumbingScheduleShared.scheduleAutoSave()"
         onchange="plumbingScheduleShared.scheduleAutoSave()"
         class="plumbing-signature-name plumbing-signatory-input w-full bg-transparent text-center outline-none"
         placeholder="Enter prepared by name">
  <input id="plumbing-prepared-designation" type="text"
         value="${String(state.preparedDesignation||'IT Focal').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
         oninput="plumbingScheduleShared.scheduleAutoSave()"
         onchange="plumbingScheduleShared.scheduleAutoSave()"
         class="plumbing-signature-role plumbing-signatory-input plumbing-signatory-designation w-full border-0 border-b border-dashed border-slate-300 bg-transparent text-center outline-none"
         title="Click to edit Prepared By designation"
         placeholder="Enter designation">
</div>
<div class="plumbing-signature">
<div class="plumbing-signature-label">Approved By:</div>
<input id="plumbing-approved-by" type="text"
       value="${String(state.approvedBy||'MARIA BELLBA B. ATIENZA').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
       oninput="plumbingScheduleShared.scheduleAutoSave()"
       onchange="plumbingScheduleShared.scheduleAutoSave()"
       class="plumbing-signature-name plumbing-signatory-input w-full bg-transparent text-center outline-none"
       placeholder="Enter approved by name">
<input id="plumbing-approved-designation" type="text"
       value="${String(state.approvedDesignation||'Supervising TESDS').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}"
       oninput="plumbingScheduleShared.scheduleAutoSave()"
       onchange="plumbingScheduleShared.scheduleAutoSave()"
       class="plumbing-signature-role plumbing-signatory-input plumbing-signatory-designation w-full border-0 border-b border-dashed border-slate-300 bg-transparent text-center outline-none"
       title="Click to edit Approved By designation"
       placeholder="Enter designation">
</div>
</div>
</div>
</section>
<script>
setTimeout(function () {
  if (window.plumbingScheduleShared) {

    if (typeof window.plumbingScheduleShared.bindScreenFit === 'function') {

      window.plumbingScheduleShared.bindScreenFit();
    }

    if (typeof window.plumbingScheduleShared.fitScreenForm === 'function') {

      window.plumbingScheduleShared.fitScreenForm();
    }
  }
}, 0);
<\\/script>
</div>
`;
}

function printForm() {
  const printArea = document.getElementById('plumbing-print-area');
  if (!printArea) {
    alert('Plumbing Maintenance Schedule is not available for printing.');
    return;
  }
  const printWindow = window.open('', '_blank', 'width=1500,height=900');
  if (!printWindow) {
    alert('Please allow pop-ups so the A4 portrait print preview can open.');
    return;
  }
  const clone = printArea.cloneNode(true);
  window.maintenanceProgress?.restorePrintLayout(clone);
  clone.style.zoom = '1';
  clone.style.width = '100%';
  clone.removeAttribute('data-plumbing-fit-sheet');
  // Convert the year input into plain printable text.
  const sourceYear = printArea.querySelector('#plumbing-year');
  const clonedYear = clone.querySelector('#plumbing-year');
  if (sourceYear && clonedYear) {
    const yearText = clone.ownerDocument.createElement('span');
    yearText.className = 'plumbing-print-year';
    yearText.textContent = String(sourceYear.value || '').trim();
    clonedYear.replaceWith(yearText);
  }
  const sourceArea=printArea.querySelector('#plumbing-area'),clonedArea=clone.querySelector('#plumbing-area');
  if(sourceArea&&clonedArea){
    const areaText=clone.ownerDocument.createElement('span');
    areaText.className='plumbing-print-area';
    areaText.textContent=String(sourceArea.value||'').trim()||'—';
    clonedArea.replaceWith(areaText);
  }
  // Convert editable signatory fields to clean printable text.
  const sourceSignatories=printArea.querySelectorAll('.plumbing-signatory-input');
  const clonedSignatories=clone.querySelectorAll('.plumbing-signatory-input');
  sourceSignatories.forEach((sourceField,index)=>{
    const targetField=clonedSignatories[index];
    if(!targetField)return;
    const value=clone.ownerDocument.createElement('div');
    const isDesignation=sourceField.classList.contains('plumbing-signatory-designation');
    value.className=isDesignation
      ?'plumbing-print-signatory-designation plumbing-signature-role'
      :'plumbing-print-signatory-name plumbing-signature-name';
    value.textContent=String(sourceField.value||'').trim();
    targetField.replaceWith(value);
  });
  // Synchronize the current ✓ / X marks in the cloned print copy.
  const sourceStatusInputs = printArea.querySelectorAll('.plumbing-status-value');
  const clonedStatusInputs = clone.querySelectorAll('.plumbing-status-value');
  sourceStatusInputs.forEach((sourceInput, index) => {
    const targetInput = clonedStatusInputs[index];
    if (!targetInput) return;
    const status = normalizeStatus(sourceInput.value);
    const wrapper = targetInput.closest('.plumbing-status-cell');
    const symbol = wrapper?.querySelector('.plumbing-status-symbol');
    targetInput.value = status;
    if (symbol) {
      symbol.textContent = statusSymbol(status);
      symbol.classList.toggle('is-x', status === 'x');
    }
  });
  const styles = `
  * {
    box-sizing: border-box;
  }
  html,
  body {
    margin: 0;
    padding: 0;
    width: 100%;
    background: #ffffff;
    color: #000000;
    font-family: Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .plumbing-print-sheet {
    width: 283mm;
    max-width: 283mm;
    margin: 0 auto;
    padding-top: 2mm;
  }
  .plumbing-sheet {
    width: 100% !important;
    min-width: 0 !important;
    margin: 0 auto !important;
    font-family: Arial, Helvetica, sans-serif !important;
    font-size: 6.5px !important;
    color: #000000 !important;
  }
  .plumbing-header {
    text-align: center !important;
    line-height: 1.2 !important;
    margin-bottom: 4mm !important;
  }
  .plumbing-title {
    margin-top: 3mm !important;
    font-size: 11px !important;
    font-weight: 700 !important;
  }
  .plumbing-year-line {
    display: flex !important;
    justify-content: center !important;
    align-items: center !important;
    gap: 2mm !important;
    margin-top: 1.5mm !important;
    font-size: 8px !important;
  }
  .plumbing-print-year,
  .plumbing-print-area {
    display:inline-block;
    min-width: 22mm;
    border-bottom: 0.6px solid #000000;
    text-align: center;
    font-size: 8px;
    font-weight: 700;
    padding-bottom: 0.5mm;
  }
  .plumbing-table {
    width: 100% !important;
    table-layout: fixed !important;
    border-collapse: collapse !important;
  }
  .plumbing-table th,
  .plumbing-table td {
    border: 0.6px solid #000000 !important;
    padding: 1px 1.5px !important;
    vertical-align: middle !important;
    color: #000000 !important;
    background: #ffffff !important;
  }
  .plumbing-table th {
    font-weight: 700 !important;
    text-align: center !important;
  }
  .plumbing-article {
    width: 28mm !important;
    vertical-align: top !important;
    padding-top: 1.5mm !important;
  }
  .plumbing-task {
    width: 72mm !important;
    white-space: normal !important;
    overflow-wrap: anywhere !important;
  }
  .plumbing-frequency-heading {
    height: 8mm !important;
    font-size: 7px !important;
  }
  .plumbing-month-label {
    width: auto !important;
    min-width: 0 !important;
    height: 24mm !important;
    padding: 1mm !important;
    vertical-align: middle !important;
    text-align: center !important;
    line-height: 1.2 !important;
    font-size: 6px !important;
    font-weight: 500 !important;
    overflow-wrap: anywhere !important;
  }
  .plumbing-monthly-label {
    height: 12mm !important;
  }
  .plumbing-status-cell {
    height: 6mm !important;
    text-align: center !important;
    cursor: default !important;
    user-select: none !important;
  }
  .plumbing-status-value {
    display: none !important;
  }
  .plumbing-status-symbol {
    display: inline-block !important;
    min-width: 0 !important;
    min-height: 0 !important;
    font-family: Arial, Helvetica, sans-serif !important;
    font-size: 11px !important;
    font-weight: 700 !important;
    line-height: 1 !important;
    color: #000000 !important;
  }
  .plumbing-legend {
    display: flex !important;
    gap: 5mm !important;
    flex-wrap: wrap !important;
    margin-top: 3mm !important;
    font-size: 6.5px !important;
    color: #000000 !important;
  }
  .plumbing-signatures {
    display: grid !important;
    grid-template-columns: 1fr 1fr !important;
    gap: 20mm !important;
    margin-top: 8mm !important;
    padding: 0 10mm !important;
    font-size: 7px !important;
    page-break-inside: avoid !important;
    break-inside: avoid !important;
  }
  .plumbing-signature {
    text-align: center !important;
  }
  .plumbing-signature-label {
    text-align: left !important;
    margin-bottom: 5mm !important;
  }
  .plumbing-signature-name {
    border-bottom: 0.6px solid #000000 !important;
    font-weight: 700 !important;
    padding-bottom: 0.8mm !important;
  }
  .plumbing-print-signatory-name{width:100%!important;text-align:center!important;text-transform:uppercase!important}
  .plumbing-print-signatory-designation{
    width:100%!important;
    margin-top:1mm!important;
    text-align:center!important;
    font-size:7px!important;
    font-style:italic!important;
    font-weight:400!important;
    text-transform:none!important;
  }
  .plumbing-signature-role {
    margin-top: 1mm !important;
    font-style: italic !important;
  }
  `;
  window.gpmpPrint.writeIndividual(printWindow, clone, styles, 'plumbing-print-sheet');
}

function reloadForYear(year) {
  const numericYear =
  Number(year);
  if (
  !Number.isInteger(numericYear) ||
  numericYear < 2000 ||
  numericYear > 2100
  ) {
    return;
  }
  const current =
  getSelectedDate();
  const monthDay =
  /^\d{4}-(\d{2}-\d{2})$/.exec(
  current
  )?.[1] || '01-01';
  const nextDate =
  `${numericYear}-${monthDay}`
  saveSelectedDate(
  nextDate
  );
  loadDate(
  nextDate,
  currentMode,
  {
    force: true,
    rerender: true
  }
  );
}

function buildGpmpRows(groupName,groupData,stateGroup){
  return flattenRows(groupData).map(row=>({
    article:String(row.article||'').trim(),
    task:String(row.task||'').trim(),
    first:!!row.first,
    articleRowspan:Number(row.articleRowspan||0),
    rowIndex:String(row.statusRowKey||''),
    statuses:Array.from(
      {length:12},
      (_,monthIndex)=>
        normalizeStatus(
          stateGroup?.[
            statusKey(
              groupName,
              row.statusRowKey,
              monthIndex
            )
          ]||''
        )
    )
  }));
}

async function applyGpmpStatusUpdate(update={}) {
  const group=String(update.group||'').trim().toLowerCase();
  const rowIndex=String(update.rowIndex??'').trim();
  const monthIndex=Number(update.monthIndex);
  const status=normalizeStatus(update.status);
  const requestedDate=String(update.date||update.period||'').trim();
  const period=/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)?requestedDate:getSelectedDate();
  if(
  !['weekly','monthly'].includes(group)||
  !rowIndex||
  !Number.isInteger(monthIndex)||
  monthIndex<0||
  monthIndex>11
  ){
    return{
      success:false,
      synced:false,
      error:'Invalid Plumbing GPMP status target.'
    };
  }
  if(
  typeof api==='undefined'||
  typeof api.post!=='function'
  ){
    return{
      success:false,
      synced:false,
      error:'Plumbing Maintenance database API is unavailable.'
    };
  }
  let sourceState=null;
  try{
    const current=await fetchPlumbingRecordFromDatabase(period);
    if(
    current?.success&&
    current?.found&&
    current?.data&&
    typeof current.data==='object'
    ){
      sourceState=
      current.data.data&&
      typeof current.data.data==='object'&&
      !Array.isArray(current.data.data)
      ?current.data.data
      :current.data;
    }
  }catch(error){
    console.warn(
    'Plumbing GPMP source refresh failed before update:',
    error
    );
  }
  const normalized = applyEffectivePlumbingStructure(
    normalizeLoadedState(sourceState || defaults()), period);
  const key=
  statusKey(
  group,
  rowIndex,
  monthIndex
  );
  const targetGroup=
  group==='weekly'
  ?normalized.weekly
  :normalized.monthly;
  if(
  !targetGroup||
  typeof targetGroup!=='object'
  ){
    return{
      success:false,
      synced:false,
      error:'Plumbing GPMP target no longer matches the maintenance form structure.'
    };
  }
  const editBasis = JSON.parse(JSON.stringify(normalized));
  targetGroup[key]=status;
  const savedBy=
  getCurrentSaverName()||
  currentSavedBy||
  'System User';
  const savedAt=
  new Date().toISOString();
  normalized.year=
  period.slice(0,4);
  normalized.__record_meta={
    ...(normalized.__record_meta&&typeof normalized.__record_meta==='object'
    ?normalized.__record_meta
    :{}),
    savedBy,
    savedAt
  };
  const result=await api.post(
  'saveMaintenanceForm',
  {
    form_type:FORM_TYPE,
    formType:FORM_TYPE,
    form_name:FORM_NAME,
    formName:FORM_NAME,
    role:'shared',
    period,
    recordId:[
    FORM_TYPE,
    'shared',
    period
    ].join(':'),
    saved_by:savedBy,
    savedBy,
    editBasis,
    maintenanceEditSource: 'override',
    data:normalized
  }
  );
  if (result?.success && result.data) Object.assign(normalized, result.data);
  if(result?.success){
    const finalUpdated=
    result.lastUpdated||
    result.updated_at||
    result.updatedAt||
    savedAt;
    const finalSavedBy=
    getSavedByFromRecord(
    result,
    normalized
    )||
    savedBy;
    if(period===getSelectedDate()){
      currentRecordFound=true;
      currentLastUpdated=finalUpdated;
      currentSavedBy=finalSavedBy;
      saveLocal(normalized);
      setCachedRecord(
      period,
      normalized,
      currentLastUpdated,
      currentSavedBy
      );
      rerenderCurrentForm(
      currentMode
      );
    }
    const authoritativeRecord =
    publishPlumbingAuthoritativeRecord(
    period,
    normalized,
    finalUpdated,
    finalSavedBy,
    result,
    'plumbing-admin-override'
    );
    try {
      window.dispatchEvent(
      new CustomEvent(
      'itsm:plumbing-occurrence-saved',
      {
        detail: {
          formType: FORM_TYPE,
          period,
          group,
          rowIndex,
          monthIndex,
          record: authoritativeRecord
        }
      }
      )
      );
    } catch (error) {}
  }
  return result;
}

function getGpmpArticleDefinition(){
  const source=loadState();
  const structure=normalizePlumbingStructure(source.structure);
  const year=String(source?.year||getSelectedYear());
  return{
    key:'plumbing_pm',
    article:'PLUMBING',
    title:'Plumbing System Maintenance Schedule',
    formType:FORM_TYPE,
    year,
    area:String(source?.area||'').trim(),
    weeklyLabels:buildWeeklyLabels(year),
    monthlyLabels:buildMonthlyLabels(year),
    weeklyRows:buildGpmpRows('weekly',structure.weekly,source.weekly),
    monthlyRows:buildGpmpRows('monthly',structure.monthly,source.monthly)
  };
}

function getDefaultGpmpArticleDefinition(){
  const source=applyEffectivePlumbingStructure(defaults(),getSelectedDate());
  const structure=normalizePlumbingStructure(source.structure);
  const year=String(source?.year||getSelectedYear());
  return{
    key:'plumbing_pm',
    article:'PLUMBING',
    title:'Plumbing System Maintenance Schedule',
    formType:FORM_TYPE,
    year,
    area:String(source?.area||'').trim(),
    weeklyLabels:buildWeeklyLabels(year),
    monthlyLabels:buildMonthlyLabels(year),
    weeklyRows:buildGpmpRows('weekly',structure.weekly,source.weekly),
    monthlyRows:buildGpmpRows('monthly',structure.monthly,source.monthly)
  };
}
if (
typeof window !== 'undefined' &&
!window.__itsmPlumbingRemoteRecordBound
) {
  window.__itsmPlumbingRemoteRecordBound = true;
  let plumbingRemoteRefreshTimer = 0;
  window.addEventListener(
  'maintenancecloud:remote-record',
  (event) => {
    const record =
    event?.detail?.record ||
    event?.detail?.data ||
    null;
    if (
    !record ||
    typeof record !== 'object'
    ) {
      return;
    }
    const formType =
    String(
    record?.formType ||
    record?.form_type ||
    ''
    ).trim();
    if (formType !== FORM_TYPE) {
      return;
    }
    const recordPeriod =
    String(
    record?.period ||
    ''
    ).trim();
    const selectedYear =
    getSelectedYear();
    const sameCalendarYear =
    recordPeriod === selectedYear ||
    recordPeriod.startsWith(
    selectedYear + '-'
    );
    if (!sameCalendarYear) {
      return;
    }
    if (plumbingRemoteRefreshTimer) {
      window.clearTimeout(
      plumbingRemoteRefreshTimer
      );
    }
    plumbingRemoteRefreshTimer =
    window.setTimeout(
    async () => {
      plumbingRemoteRefreshTimer = 0;
      try {
        const remoteData =
          record?.data?.data &&
          typeof record.data.data === 'object' &&
          !Array.isArray(record.data.data)
            ? record.data.data
            : (
                record?.data &&
                typeof record.data === 'object' &&
                !Array.isArray(record.data)
                  ? record.data
                  : null
              );

        if (remoteData) {
          const normalizedRemote = applyEffectivePlumbingStructure(
            normalizeLoadedState(remoteData), getSelectedDate());

          saveLocal(normalizedRemote);
          restorePlumbingStructure(normalizedRemote.structure);

          currentRecordFound = true;
          currentLastUpdated =
            record?.lastUpdated ||
            record?.last_updated ||
            record?.updatedAt ||
            record?.updated_at ||
            currentLastUpdated ||
            new Date().toISOString();

          currentSavedBy =
            record?.savedBy ||
            record?.saved_by ||
            currentSavedBy ||
            '';

          rerenderCurrentForm(currentMode);
        }

        await loadDate(
        getSelectedDate(),
        currentMode,
        {
          force: true,
          rerender: true
        }
        );
        console.info(
        '[Plumbing] Remote database update applied',
        {
          mode: currentMode,
          selectedDate:
          getSelectedDate(),
          triggeringPeriod:
          recordPeriod,
          recordId:
          String(
          record?.recordId ||
          record?.record_id ||
          ''
          )
        }
        );
      } catch (error) {
        console.error(
        'Plumbing remote database refresh failed:',
        error
        );
      }
    },
    180
    );
  }
  );
}
if (
typeof window !== 'undefined' &&
!window.__itsmPlumbingDedicatedRefreshBound
) {
  window.__itsmPlumbingDedicatedRefreshBound = true;
  window.addEventListener(
  'itsm:maintenance-refresh',
  (event) => {
    const detail = event?.detail || {};
    if (
    detail.formType &&
    String(detail.formType) !== FORM_TYPE
    ) {
      return;
    }
    const source =
    String(
    detail.source ||
    ''
    );

    const eventRecord =
    detail.record &&
    typeof detail.record === 'object'
      ? detail.record
      : null;

    if (
    source.startsWith('plumbing-') &&
    eventRecord
    ) {
      const raw =
        eventRecord?.data?.data &&
        typeof eventRecord.data.data === 'object' &&
        !Array.isArray(eventRecord.data.data)
          ? eventRecord.data.data
          : (
              eventRecord?.data &&
              typeof eventRecord.data === 'object' &&
              !Array.isArray(eventRecord.data)
                ? eventRecord.data
                : null
            );

      if (raw) {
        const normalized = applyEffectivePlumbingStructure(
          normalizeLoadedState(raw), getSelectedDate());

        saveLocal(normalized);
        restorePlumbingStructure(normalized.structure);

        currentRecordFound = true;
        currentLastUpdated =
          eventRecord?.lastUpdated ||
          eventRecord?.last_updated ||
          eventRecord?.updatedAt ||
          eventRecord?.updated_at ||
          currentLastUpdated ||
          new Date().toISOString();

        currentSavedBy =
          eventRecord?.savedBy ||
          eventRecord?.saved_by ||
          currentSavedBy ||
          '';

        rerenderCurrentForm(currentMode);
      }

      return;
    }

    loadDate(
    getSelectedDate(),
    currentMode,
    {
      force: true,
      rerender: true
    }
    ).catch((error) => {
      console.error(
      'Plumbing database refresh failed:',
      error
      );
    });
  }
  );
}
registerPlumbingStructureManager();
ensurePlumbingStructurePolling();
window.setTimeout(() => {
  refreshPlumbingStructureRecords({ force: true, rerender: false })
    .catch(error => console.warn('[Plumbing] Initial master structure load deferred:', error));
}, 0);

return {
  version: MODULE_VERSION,
  registerStructureManager: registerPlumbingStructureManager,
  scheduleAutoSave,
  render,
  save,
  printForm,
  cycleStatus,
  reloadForYear,
  fitScreenForm,
  bindScreenFit,
  initialize,
  loadDate,
  refreshCurrentDateFromDatabase,
  getSelectedDate,
  renderDateRecordBar,
  applyGpmpStatusUpdate,
  getGpmpArticleDefinition,
  getDefaultGpmpArticleDefinition
};
})();
