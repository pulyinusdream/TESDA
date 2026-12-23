const repairAssetLoader = (() => {

    "use strict";

    let assets = [];

    let loadingPromise = null;

    let selectedAsset = null;

    let assetMeta = new Map();

    const OTHER_ASSET_VALUE = "__OTHER_UNLISTED__";

    const OTHER_ASSET_LABEL = "Other / Equipment Not Listed";

    const getApi = () => typeof api !== "undefined" ? api : window.api;

    const getUi = () => typeof ui !== "undefined" ? ui : window.ui;

    const getViews = () => typeof views !== "undefined" ? views : window.views;

    const getRouter = () => typeof router !== "undefined" ? router : window.router;

    const getAssetManager = () => typeof assetManager !== "undefined" ? assetManager : window.assetManager;

    /* Asset cache */
    function buildAssetMeta(records) {
        const next = new Map();

        (records || []).forEach((asset) => {
            const id = getAssetId(asset);
            if (!id) return;

            next.set(id, {
                category: getAssetCategory(asset),
                searchText: [
                    id,
                    getAssetName(asset),
                    getAssetUser(asset),
                    asset?.brand,
                    asset?.status,
                    asset?.raw?.serialNumber,
                    asset?.raw?.remarks
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
            });
        });

        assetMeta = next;
    }

    function getAssetMeta(asset) {
        const id = getAssetId(asset);

        if (id && assetMeta.has(id)) {
            return assetMeta.get(id);
        }

        return {
            category: getAssetCategory(asset),
            searchText: [
                id,
                getAssetName(asset),
                getAssetUser(asset),
                asset?.brand,
                asset?.status,
                asset?.raw?.serialNumber,
                asset?.raw?.remarks
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
        };
    }

    function getAssetId(asset) {

        return String(

            asset?.id ||

            asset?.property_no ||

            asset?.propertyNo ||

            asset?.propNo ||

            ""

        ).trim();

    }

    function getAssetName(asset) {

        return String(

            asset?.name ||

            asset?.article ||

            asset?.description ||

            asset?.desc ||

            asset?.raw?.desc ||

            "Asset"

        ).trim();

    }

    function getAssetUser(asset) {

        return String(

            asset?.user ||

            asset?.accountable ||

            asset?.assigned_user ||

            asset?.raw?.accountable ||

            asset?.raw?.remarks ||

            ""

        ).replace(/^Issued to\s+/i, "").trim();

    }

    function normalizeCategory(value) {

        const category = String(value || "").trim().toLowerCase();

        if (category.includes("general")) return "General Equipment";

        if (category.includes("it") || category.includes("ict")) return "IT Equipment";

        return "";

    }

    function getAssetCategory(asset) {

        const directCategory = normalizeCategory(

            asset?.category ||

            asset?.asset_category ||

            asset?.assetCategory ||

            asset?.raw?.category

        );

        if (directCategory) return directCategory;

        const uacs = String(asset?.uacs || asset?.raw?.uacs || "");

        const description = getAssetName(asset).toLowerCase();

        const ictCodes = ["1060503000", "5020321002"];

        const ictTerms = [

            "computer", "desktop", "laptop", "printer", "scanner", "monitor",

            "keyboard", "mouse", "ups", "switch", "router", "server",

            "hard drive", "storage", "signature pad", "usb", "network"

        ];

        return ictCodes.includes(uacs) || ictTerms.some(term => description.includes(term))

            ? "IT Equipment"

            : "General Equipment";

    }

    function extractAssets(response) {

        if (Array.isArray(response)) return response;

        if (Array.isArray(response?.assets)) return response.assets;

        if (Array.isArray(response?.data)) return response.data;

        if (Array.isArray(response?.records)) return response.records;

        return [];

    }

    function getExistingRegistry() {

        const manager = getAssetManager();

        const appRouter = getRouter();

        const registries = [

            assets,

            window.allAssetsData,

            window.userAssetRegistry,

            window.aimsAssets,

            manager?.currentAssets,

            manager?.assets,

            appRouter?.allAssets,

            appRouter?.currentAssets

        ];

        return registries.find(registry => Array.isArray(registry) && registry.length > 0) || [];

    }

    function publishRegistry(records) {
        const manager = getAssetManager();
        const appRouter = getRouter();
        const viewRenderer = getViews();

        assets = Array.isArray(records) ? records : [];
        buildAssetMeta(assets);

        window.allAssetsData = assets;
        window.userAssetRegistry = assets;
        window.aimsAssets = assets;

        if (manager) {
            manager.currentAssets = assets;

            if (typeof manager._buildAssetIndexes === "function") {
                manager._buildAssetIndexes(assets);
            }
        }

        if (appRouter) {
            appRouter.currentData = assets;
            appRouter.allAssets = assets;
            appRouter.currentAssets = assets;

            if (appRouter._datasetLoaded) {
                appRouter._datasetLoaded.assets = true;
            }
        }

        if (
            viewRenderer &&
            typeof viewRenderer.initializeAssetRegistry === "function"
        ) {
            viewRenderer.initializeAssetRegistry(assets);
        }
    }

    /* Loading */
    async function fetchAssets(force = false) {
        const existing = getExistingRegistry();

        if (!force && existing.length > 0) {
            publishRegistry(existing);
            return existing;
        }

        if (loadingPromise) {
            return loadingPromise;
        }

        loadingPromise = (async () => {
            const appRouter = getRouter();
            const apiClient = getApi();

            if (
                appRouter &&
                typeof appRouter._ensureDataset === "function"
            ) {
                const result = await appRouter._ensureDataset(
                    "assets",
                    {
                        silent: true,
                        force
                    }
                );

                if (
                    result?.success &&
                    Array.isArray(appRouter.currentData)
                ) {
                    publishRegistry(appRouter.currentData);
                    return assets;
                }
            }

            let response = null;

            if (
                apiClient &&
                typeof apiClient.getBootstrapAssets === "function"
            ) {
                response = await apiClient.getBootstrapAssets({
                    silent: true,
                    memoryMs: force ? 0 : 1500
                });
            }

            let records = extractAssets(response);

            if (
                records.length === 0 &&
                apiClient &&
                typeof apiClient.getAimsAssets === "function"
            ) {
                try {
                    response = await apiClient.getAimsAssets({
                        silent: true
                    });
                    records = extractAssets(response);
                } catch (fallbackError) {
                    console.warn(
                        "Repair asset fallback request failed:",
                        fallbackError
                    );
                }
            }

            if (
                records.length === 0 &&
                apiClient &&
                typeof apiClient.getSilent === "function"
            ) {
                response = await apiClient.getSilent(
                    "getAssets",
                    force ? `&_=${Date.now()}` : ""
                );
                records = extractAssets(response);
            }

            if (!response || response.success === false) {
                throw new Error(
                    response?.message ||
                    response?.error ||
                    "The asset registry could not be loaded."
                );
            }

            publishRegistry(records);
            return records;
        })();

        try {
            return await loadingPromise;
        } finally {
            loadingPromise = null;
        }
    }

    function getSelectedCategory() {

        return document.getElementById("req-asset-category")?.value || "IT Equipment";

    }

    function getFilteredAssets(searchText = "") {
        const category = getSelectedCategory();
        const search = String(searchText || "")
            .trim()
            .toLowerCase();

        return assets.filter((asset) => {
            const meta = getAssetMeta(asset);

            return (
                meta.category === category &&
                (
                    !search ||
                    meta.searchText.includes(search)
                )
            );
        });
    }

    function getOtherSectionElements() {

        return {

            section: document.getElementById("req-other-asset-section"),

            id: document.getElementById("req-other-id"),

            title: document.getElementById("req-other-title"),

            problem: document.getElementById("req-other-problem"),

            context: document.getElementById("req-other-context")

        };

    }

    function generateOtherAssetId() {

        const now = new Date();

        const yyyy = now.getFullYear();

        const mm = String(now.getMonth() + 1).padStart(2, "0");

        const dd = String(now.getDate()).padStart(2, "0");

        let randomNumber;

        if (window.crypto && typeof window.crypto.getRandomValues === "function") {

            const values = new Uint32Array(1);

            window.crypto.getRandomValues(values);

            randomNumber = 100000 + (values[0] % 900000);

        } else {

            randomNumber = Math.floor(100000 + Math.random() * 900000);

        }

        return `OTH-${yyyy}${mm}${dd}-${randomNumber}`;

    }

    function ensureOtherAssetId(forceNew = false) {

        const fields = getOtherSectionElements();

        if (!fields.id) return "";

        if (forceNew || !String(fields.id.value || "").trim()) {

            fields.id.value = generateOtherAssetId();

        }

        return String(fields.id.value || "").trim();

    }

    /* Other asset mode */
    function setOtherAssetMode(enabled, options = {}) {

        const fields = getOtherSectionElements();

        const assetDetails = document.getElementById("asset-details");

        const categoryBlock = document.getElementById("req-asset-category-block");

        const pickerBlock = document.getElementById("req-asset-picker-block");

        const pickerPanel = document.getElementById("req-asset-panel");

        const legacyComputerDetails = document.getElementById("req-legacy-computer-details");

        const legacySoftwareCard = document.getElementById("req-legacy-software-card");

        const legacyRepairCard = document.getElementById("req-legacy-repair-card");

        if (fields.section) {

            fields.section.classList.toggle("hidden", !enabled);

        }

        if (categoryBlock) {

            categoryBlock.classList.toggle("hidden", enabled);

        }

        if (pickerBlock) {

            pickerBlock.classList.toggle("hidden", enabled);

        }

        if (legacyComputerDetails) {

            legacyComputerDetails.classList.toggle("hidden", enabled);

        }

        if (legacySoftwareCard) {

            legacySoftwareCard.classList.toggle("hidden", enabled);

        }

        if (legacyRepairCard) {

            legacyRepairCard.classList.toggle("hidden", enabled);

        }

        if (pickerPanel && enabled) {

            pickerPanel.classList.add("hidden");

        }

        if (enabled) {

            selectedAsset = null;

            window.__itsmSelectedRepairAsset = null;

            const manufacturer = document.getElementById("req-mfr");

            const model = document.getElementById("req-model");

            const serial = document.getElementById("req-sn");

            const software = document.getElementById("req-software");

            const repairRequested = document.getElementById("req-desc");

            if (manufacturer) manufacturer.value = "";

            if (model) model.value = "";

            if (serial) serial.value = "";

            if (software) software.value = "";

            if (repairRequested) repairRequested.value = "";

            const select = document.getElementById("req-asset");

            if (select && Array.from(select.options).some(option => option.value === OTHER_ASSET_VALUE)) {

                select.value = OTHER_ASSET_VALUE;

            }

            if (assetDetails) assetDetails.classList.add("hidden");

            ensureOtherAssetId(Boolean(options.forceNewId));

            if (options.focus !== false) {

                window.setTimeout(() => fields.title?.focus(), 0);

            }

            return;

        }

        if (options.clear === true) {

            if (fields.id) fields.id.value = "";

            if (fields.title) fields.title.value = "";

            if (fields.problem) fields.problem.value = "";

            if (fields.context) fields.context.value = "";

        }

    }

    function chooseOtherAsset() {

        const select = document.getElementById("req-asset");

        const label = document.getElementById("req-asset-label");

        const panel = document.getElementById("req-asset-panel");

        if (!select) return;

        if (!Array.from(select.options).some(option => option.value === OTHER_ASSET_VALUE)) {

            select.appendChild(new Option(OTHER_ASSET_LABEL, OTHER_ASSET_VALUE));

        }

        select.value = OTHER_ASSET_VALUE;

        selectedAsset = null;

        window.__itsmSelectedRepairAsset = null;

        if (label) label.textContent = OTHER_ASSET_LABEL;

        if (panel) panel.classList.add("hidden");

        setOtherAssetMode(true, { forceNewId: true, focus: true });

    }

    function createHiddenSelectOptions(records) {

        const select = document.getElementById("req-asset");

        if (!select) return;

        const previousValue = select.value;

        select.replaceChildren(new Option("-- Select an asset --", ""));

        records.forEach(asset => {

            const assetId = getAssetId(asset);

            if (!assetId) return;

            const option = new Option(`${assetId} - ${getAssetName(asset)}`, assetId);

            option.dataset.assetData = JSON.stringify(asset);

            select.appendChild(option);

        });

        select.appendChild(new Option(OTHER_ASSET_LABEL, OTHER_ASSET_VALUE));

        if (previousValue === OTHER_ASSET_VALUE) {

            select.value = OTHER_ASSET_VALUE;

        } else if (previousValue && records.some(asset => getAssetId(asset) === previousValue)) {

            select.value = previousValue;

        } else {

            select.value = "";

        }

    }

    function chooseAsset(asset) {

        const interfaceApi = getUi();

        const select = document.getElementById("req-asset");

        const label = document.getElementById("req-asset-label");

        const panel = document.getElementById("req-asset-panel");

        const assetId = getAssetId(asset);

        if (!select || !assetId) return;

        select.value = assetId;

        selectedAsset = asset;

        window.__itsmSelectedRepairAsset = asset;

        setOtherAssetMode(false, { clear: true });

        if (label) label.textContent = `${assetId} - ${getAssetName(asset)}`;

        if (panel) panel.classList.add("hidden");

        if (interfaceApi && typeof interfaceApi.handleAssetSelection === "function") {

            interfaceApi.handleAssetSelection(select);

        } else {

            select.dispatchEvent(new Event("change", { bubbles: true }));

        }

    }

    /* Picker */
    function renderPickerOptions(searchText = "") {
        const optionContainer =
            document.getElementById("req-asset-options");

        if (!optionContainer) return;

        const search = String(searchText || "")
            .trim()
            .toLowerCase();

        const categoryRecords = getFilteredAssets("");
        const records = search
            ? categoryRecords.filter(
                (asset) =>
                    getAssetMeta(asset)
                        .searchText
                        .includes(search)
            )
            : categoryRecords;

        createHiddenSelectOptions(categoryRecords);
        optionContainer.replaceChildren();

        const fragment = document.createDocumentFragment();

        records.forEach((asset) => {
            const button = document.createElement("button");
            const title = document.createElement("span");
            const details = document.createElement("span");

            button.type = "button";
            button.className =
                "w-full text-left px-3 py-2 border-b border-slate-100 hover:bg-blue-50 transition";

            title.className =
                "block text-sm font-bold text-slate-800";

            details.className =
                "block text-xs text-slate-500 mt-0.5";

            title.textContent = getAssetName(asset);
            details.textContent = [
                getAssetId(asset),
                getAssetUser(asset)
            ]
                .filter(Boolean)
                .join(" · ");

            button.append(title, details);
            button.addEventListener(
                "click",
                () => chooseAsset(asset)
            );

            fragment.appendChild(button);
        });

        const otherMatches =
            !search ||
            OTHER_ASSET_LABEL
                .toLowerCase()
                .includes(search) ||
            "other unlisted manual not listed equipment asset"
                .includes(search);

        if (otherMatches) {
            const otherButton =
                document.createElement("button");
            const title =
                document.createElement("span");
            const details =
                document.createElement("span");

            otherButton.type = "button";
            otherButton.className =
                "w-full text-left px-3 py-3 border-t border-amber-200 bg-amber-50/70 hover:bg-amber-100 transition";

            title.className =
                "block text-sm font-bold text-amber-800";

            details.className =
                "block text-xs text-amber-700 mt-0.5";

            title.textContent = OTHER_ASSET_LABEL;
            details.textContent =
                "Use this when the equipment or issue is not available in the AIMS asset list.";

            otherButton.append(title, details);
            otherButton.addEventListener(
                "click",
                chooseOtherAsset
            );

            fragment.appendChild(otherButton);
        }

        optionContainer.appendChild(fragment);

        if (!optionContainer.children.length) {
            const empty = document.createElement("div");

            empty.className =
                "p-4 text-center text-sm text-slate-500";

            empty.textContent =
                "No matching assets found.";

            optionContainer.appendChild(empty);
        }
    }

    function resetSelection() {

        selectedAsset = null;

        window.__itsmSelectedRepairAsset = null;

        const label = document.getElementById("req-asset-label");

        const details = document.getElementById("asset-details");

        const search = document.getElementById("req-asset-search");

        if (label) label.textContent = "-- Select an asset --";

        if (details) details.classList.add("hidden");

        if (search) search.value = "";

        setOtherAssetMode(false, { clear: true });

    }

    function filterByCategory() {

        resetSelection();

        renderPickerOptions("");

    }

    function togglePicker() {

        const panel = document.getElementById("req-asset-panel");

        if (!panel) return;

        panel.classList.toggle("hidden");

        if (!panel.classList.contains("hidden")) {

            renderPickerOptions(document.getElementById("req-asset-search")?.value || "");

            document.getElementById("req-asset-search")?.focus();

        }

    }

    function installUiHooks() {

        const interfaceApi = getUi();

        if (!interfaceApi || interfaceApi.__repairAssetLoaderInstalled) return;

        interfaceApi.filterAssetsByCategory = filterByCategory;

        interfaceApi.renderAssetPickerOptions = renderPickerOptions;

        interfaceApi.toggleAssetPicker = togglePicker;

        const previousHandleAssetSelection = typeof interfaceApi.handleAssetSelection === "function"

            ? interfaceApi.handleAssetSelection.bind(interfaceApi)

            : null;

        interfaceApi.handleAssetSelection = (selectElement) => {

            if (selectElement?.value === OTHER_ASSET_VALUE) {

                chooseOtherAsset();

                return;

            }

            setOtherAssetMode(false, { clear: true });

            if (previousHandleAssetSelection) {

                previousHandleAssetSelection(selectElement);

            }

        };

        interfaceApi.__repairAssetLoaderInstalled = true;

    }

    /* Modal */
    async function openRepairModal() {

        installUiHooks();

        const interfaceApi = getUi();

        setOtherAssetMode(false, { clear: true });

        if (interfaceApi && typeof interfaceApi.openModal === "function") {

            interfaceApi.openModal("repairModal");

        }

        const actionApi = typeof actions !== "undefined" ? actions : window.actions;

        if (actionApi && typeof actionApi.prepareRepairRequesterIdentity === "function") {

            actionApi.prepareRepairRequesterIdentity(true);

        } else {

            const idField = document.getElementById("req-id");

            const nameField = document.getElementById("req-from");

            if (idField) {

                const now = new Date();

                const yyyy = now.getFullYear();

                const mm = String(now.getMonth() + 1).padStart(2, "0");

                const dd = String(now.getDate()).padStart(2, "0");

                const randomNumber = Math.floor(100000 + Math.random() * 900000);

                idField.value = `USR-${yyyy}${mm}${dd}-${randomNumber}`;

            }

            if (nameField) nameField.value = "";

        }

        const button = document.getElementById("req-asset-button");

        const label = document.getElementById("req-asset-label");

        if (button) button.disabled = true;

        if (label) label.textContent = "Loading assets...";

        try {

            await fetchAssets(false);

            filterByCategory();

        } catch (error) {

            console.error("Repair assets failed to load:", error);

            if (label) label.textContent = "Unable to load assets";

            const optionContainer = document.getElementById("req-asset-options");

            if (optionContainer) {

                optionContainer.textContent = error.message || "Unable to load assets.";

            }

        } finally {

            if (button) button.disabled = false;

        }

    }

    function openOtherAssetMode() {

        installUiHooks();

        chooseOtherAsset();

    }

    function closeOtherAssetMode() {

        const select = document.getElementById("req-asset");

        if (select && select.value === OTHER_ASSET_VALUE) {

            select.value = "";

        }

        selectedAsset = null;

        window.__itsmSelectedRepairAsset = null;

        setOtherAssetMode(false, { clear: true });

        const label = document.getElementById("req-asset-label");

        const details = document.getElementById("asset-details");

        const panel = document.getElementById("req-asset-panel");

        if (label) label.textContent = "-- Select an asset --";

        if (details) details.classList.add("hidden");

        if (panel) panel.classList.add("hidden");

    }

    function prepare() {
        installUiHooks();

        const existing = getExistingRegistry();
        if (existing.length) {
            publishRegistry(existing);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            prepare,
            { once: true }
        );
    } else {
        prepare();
    }

    function getSelectedAsset() {

        return selectedAsset || window.__itsmSelectedRepairAsset || null;

    }

    function isOtherAssetSelected() {

        return document.getElementById("req-asset")?.value === OTHER_ASSET_VALUE;

    }

    function getOtherAssetDetails() {

        const fields = getOtherSectionElements();

        return {

            selected: isOtherAssetSelected(),

            id: String(fields.id?.value || "").trim(),

            title: String(fields.title?.value || "").trim(),

            problem: String(fields.problem?.value || "").trim(),

            context: String(fields.context?.value || "").trim()

        };

    }

    return Object.freeze({

        load: fetchAssets,

        getSelectedAsset,

        getOtherAssetDetails,

        isOtherAssetSelected,

        openOtherAssetMode,

        closeOtherAssetMode,

        openRepairModal,

        filterByCategory,

        renderPickerOptions,

        togglePicker

    });

})();

window.repairAssetLoader = repairAssetLoader;
