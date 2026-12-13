(function() {
    const strings = KeyXtractorSetupStrings;
    const i18n = KeyXtractorSetupI18n;
    const guide = KeyXtractorSetupGuide;
    const apiKeys = KeyXtractorApiKey;
    const importer = KeyXtractorHistoryImport;
    const migration = KeyXtractorMigration;
    const BACKEND_BASE = "https://keyxtractor.decryptlabs.com";
    const GUIDE_URL = "https://keyxtractor.decryptlabs.com/extension-guide";
    const LANGUAGE_KEY = "setupLanguage";
    const CONTACT = "@ZANE_WASLEY";
    const CONTACT_URL = "https://t.me/ZANE_WASLEY";
    const CDM_RETRIES = 10;
    const CDM_RETRY_MS = typeof KX_WELCOME_CDM_RETRY_MS === "number" ? KX_WELCOME_CDM_RETRY_MS : 1000;

    const model = { language: "en", browser: "unknown", version: "", migration: null };

    function storageGet(keys) {
        return new Promise(resolve => chrome.storage.local.get(keys, resolve));
    }

    function storageSet(items) {
        return new Promise(resolve => chrome.storage.local.set(items, resolve));
    }

    function t(key, params) {
        return i18n.translate(strings, model.language, key, params);
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = value;
    }

    function show(id, visible) {
        const element = document.getElementById(id);
        if (element) element.hidden = !visible;
    }

    function render() {
        document.documentElement.lang = model.language;
        document.documentElement.dir = strings[model.language].dir || "ltr";
        const browserName = guide.browserName(model.browser) || "Chromium";
        document.title = t("welcomeTitle", { browser: browserName });
        setText("welcomeTitle", t("welcomeTitle", { browser: browserName }));
        setText("welcomeVersion", t("welcomeVersion", { version: model.version }));
        setText("apiKeyLabel", t("apiKeyLabel"));
        const input = document.getElementById("apiKeyInput");
        if (input) input.placeholder = t("apiKeyPlaceholder");
        setText("saveButton", t("save"));
        setText("checksTitle", t("checksTitle"));
        setText("anotherBrowserTitle", t("anotherBrowserTitle"));
        setText("anotherBrowserText", t("anotherBrowserText"));
        const guideLink = document.getElementById("guideLink");
        if (guideLink) { guideLink.textContent = t("openGuide"); guideLink.href = GUIDE_URL; }
        setText("needKey", t("needKey", { contact: CONTACT }));
        const contact = document.getElementById("contactLink");
        if (contact) { contact.textContent = CONTACT; contact.href = CONTACT_URL; }
        setText("closeButton", t("close"));
        const select = document.getElementById("languageSelect");
        if (select) select.value = model.language;
        renderChecks();
        renderMigration();
    }

    const checks = { backend: null, cdm: null };

    function renderChecks() {
        if (checks.backend !== null) setText("checkBackend", t(checks.backend ? "checkBackendOk" : "checkBackendFail"));
        if (checks.cdm) {
            const parts = [];
            if (checks.cdm.widevine) parts.push(t("checkWidevine"));
            if (checks.cdm.playready) parts.push(t("checkPlayReady"));
            setText("checkCdm", parts.length ? parts.join(" ") : t("checkNoCdm"));
        }
    }

    async function checkBackend() {
        try {
            const response = await fetch(`${BACKEND_BASE}/health`, { method: "GET", cache: "no-store" });
            checks.backend = Boolean(response && response.ok);
        } catch (_) {
            checks.backend = false;
        }
        renderChecks();
    }

    async function checkCdm() {
        for (let attempt = 0; attempt < CDM_RETRIES; attempt += 1) {
            const data = await storageGet("nativeCdm");
            const probe = data && data.nativeCdm;
            if (probe && typeof probe === "object") {
                checks.cdm = { widevine: Boolean(probe.widevine), playready: Boolean(probe.playready && probe.playready.best) };
                renderChecks();
                return;
            }
            await new Promise(resolve => setTimeout(resolve, CDM_RETRY_MS));
        }
        checks.cdm = { widevine: false, playready: false };
        renderChecks();
    }

    async function saveKey() {
        const input = document.getElementById("apiKeyInput");
        const value = String(input && input.value || "").trim();
        if (!apiKeys.isApiKey(value)) {
            setText("saveStatus", t("invalidKey"));
            return;
        }
        await storageSet({ apiKey: value });
        if (input) input.value = value;
        setText("saveStatus", t("saved"));
    }

    function fillLanguages(select) {
        for (const [code, table] of Object.entries(strings)) {
            const option = document.createElement("option");
            option.value = code;
            option.textContent = table.languageName || code;
            select.appendChild(option);
        }
        select.addEventListener("change", async function() {
            if (!strings[select.value]) return;
            model.language = select.value;
            await storageSet({ [LANGUAGE_KEY]: model.language });
            render();
        });
    }

    async function tabsLookVivaldi() {
        if (!chrome.tabs || !chrome.tabs.query) return false;
        try {
            const tabs = await new Promise(resolve => chrome.tabs.query({}, resolve));
            return Array.isArray(tabs) && tabs.some(tab => tab && typeof tab === "object" && "vivExtData" in tab);
        } catch (_) {
            return false;
        }
    }


    function dispatch(event) {
        if (!model.migration) return;
        model.migration = migration.advance(model.migration, event);
        renderMigration();
    }

    async function findOldCopies() {
        if (!chrome.management || !chrome.management.getAll) return [];
        try {
            const list = await new Promise(resolve => chrome.management.getAll(resolve));
            return migration.oldCopiesOf(list, chrome.runtime.id);
        } catch (_) {
            return [];
        }
    }

    const EXPORT_BUTTON = "Export History as JSON";

    function setHighlighted(id, template, highlight) {
        const element = document.getElementById(id);
        if (!element) return;
        element.textContent = "";
        String(template).split("{button}").forEach((part, i) => {
            if (i > 0) {
                const strong = document.createElement("b");
                strong.textContent = highlight;
                element.appendChild(strong);
            }
            if (part) element.appendChild(document.createTextNode(part));
        });
    }

    function renderMigration() {
        const state = model.migration;
        const card = document.getElementById("migrationCard");
        if (!card) return;
        const copy = state ? migration.current(state) : null;
        const finished = Boolean(state) && !copy && state.removed.length > 0;
        card.hidden = !copy && !finished;
        if (card.hidden) return;
        const last = state.removed[state.removed.length - 1];
        show("migrationHead", Boolean(copy));
        show("migrationDone", finished);
        setText("migrationDoneTitle", finished ? t("migrationDoneTitle", { version: last.version }) : "");
        setText("migrationDoneHint", finished ? t("migrationDoneHint") : "");
        const position = copy ? migration.stepIndex(state) : -1;
        migration.STEPS.forEach((step, i) => show(`migrationStep${i + 1}Body`, i === position));
        if (!copy) return;
        setText("migrationEyebrow", t("migrationEyebrow"));
        setText("migrationTitle", t("migrationTitle", { version: copy.version }));
        setText("migrationSub", t("migrationSub"));
        const total = state.copies.length + state.removed.length;
        show("migrationCounter", total > 1);
        setText("migrationCounter", total > 1 ? t("migrationCounter", { index: state.removed.length + 1, count: total }) : "");
        show("migrationRemovedNote", Boolean(last));
        setText("migrationRemovedNote", last ? t("migrationRemoved", { version: last.version }) : "");
        [["migrationDotSave", "migrationDotSave"], ["migrationDotImport", "migrationDotImport"], ["migrationDotRemove", "migrationDotRemove"]].forEach(([id, key], i) => {
            setText(id, t(key));
            const item = document.getElementById(`migrationDot${i + 1}`);
            if (item) {
                item.classList.toggle("is-done", i < position);
                item.classList.toggle("is-current", i === position);
            }
            setText(`migrationDotNum${i + 1}`, i < position ? "✓" : String(i + 1));
        });
        setHighlighted("migrationStep1Do", t("migrationStep1Do"), EXPORT_BUTTON);
        setText("migrationTag", t("migrationTag"));
        setText("migrationStep1Hint", t("migrationStep1Hint"));
        setText("migrationSkip", t("migrationSkip"));
        setText("migrationHaveFile", t("migrationHaveFile"));
        setText("migrationOpenTab", t("migrationOpenTab"));
        show("migrationOffBox", !copy.enabled);
        show("oldFrameBox", copy.enabled);
        setText("migrationOff", t("migrationOff"));
        setText("migrationTurnOn", t("migrationTurnOn"));
        setText("migrationTurnOnStatus", state.turnOnFailed ? t("migrationTurnOnFailed") : "");
        const frame = document.getElementById("oldHistoryFrame");
        if (frame) {
            const url = state.step === "export" && copy.enabled ? migration.historyPageOf(copy.id) : "about:blank";
            if (frame.src !== url) frame.src = url;
        }
        setText("migrationStep2Do", t("migrationStep2Do"));
        show("migrationFileChip", Boolean(state.file));
        setText("migrationFileName", state.file);
        setText("migrationInDownloads", t("migrationInDownloads"));
        setText("migrationChooseFile", t("migrationChooseFile"));
        setText("migrationImportStatus", state.problem ? t("migrationImportProblem") : "");
        setText("migrationStep2Hint", t("migrationStep2Hint"));
        setText("migrationStep3Do", t("migrationStep3Do", { version: copy.version }));
        show("migrationSavedChip", state.imported);
        setText("migrationStep3Saved", state.imported ? t("migrationStep3Saved") : "");
        setText("migrationStep3Count", state.imported ? t("migrationStep3Count", { count: state.added + state.duplicates }) : "");
        setText("migrationRemove", t("migrationRemove", { version: copy.version }));
        setText("migrationConfirmNote", t("migrationConfirmNote"));
        setText("migrationRemoveStatus", state.cancelled ? t("migrationRemoveCancelled") : "");
        setText("migrationStep3Hint", t(state.imported ? "migrationStep3Hint" : "migrationStep3HintSkipped"));
    }

    function watchDownloads() {
        if (!chrome.downloads || !chrome.downloads.onChanged || !chrome.downloads.search) return;
        chrome.downloads.onChanged.addListener(delta => {
            if (!delta || !delta.state || delta.state.current !== "complete") return;
            chrome.downloads.search({ id: delta.id }, items => {
                const item = Array.isArray(items) ? items[0] : null;
                if (!item || !migration.isHistoryExport(item.filename)) return;
                dispatch({ type: "exported", file: item.filename });
            });
        });
    }

    async function importExportFile(file) {
        let content = "";
        try {
            content = await file.text();
        } catch (_) {
            content = "";
        }
        const { records, problem } = importer.parseExportText(content);
        if (problem) {
            dispatch({ type: "importProblem" });
            return;
        }
        const data = await storageGet({ history: [] });
        const history = Array.isArray(data.history) ? data.history : [];
        const outcome = importer.mergeImport(history, records, { now: new Date().toISOString(), fileName: file.name });
        if (!outcome.added && !outcome.duplicates) {
            dispatch({ type: "importProblem" });
            return;
        }
        await storageSet({ history: outcome.history });
        dispatch({ type: "imported", added: outcome.added, duplicates: outcome.duplicates });
    }

    async function pickExportFile() {
        if (typeof window.showOpenFilePicker === "function") {
            let handles;
            try {
                handles = await window.showOpenFilePicker({ id: "kx-history-export", startIn: "downloads", multiple: false, types: [{ description: "JSON", accept: { "application/json": [".json"] } }] });
            } catch (_) {
                return;
            }
            const file = handles && handles[0] ? await handles[0].getFile() : null;
            if (file) await importExportFile(file);
            return;
        }
        const input = document.getElementById("migrationFileInput");
        if (input) input.click();
    }

    function removeCopy() {
        const copy = model.migration ? migration.current(model.migration) : null;
        if (!copy || !chrome.management || !chrome.management.uninstall) return;
        chrome.management.uninstall(copy.id, { showConfirmDialog: true }, () => {
            if (chrome.runtime.lastError) {
                dispatch({ type: "removeCancelled" });
                return;
            }
            dispatch({ type: "removed", id: copy.id });
        });
    }

    function turnOnCopy() {
        const copy = model.migration ? migration.current(model.migration) : null;
        if (!copy || !chrome.management || !chrome.management.setEnabled) return;
        chrome.management.setEnabled(copy.id, true, () => {
            if (chrome.runtime.lastError) {
                model.migration = { ...model.migration, turnOnFailed: true };
                renderMigration();
                return;
            }
            model.migration = { ...model.migration, turnOnFailed: false };
            dispatch({ type: "enabled", id: copy.id, enabled: true });
        });
    }

    function openOldPage() {
        const copy = model.migration ? migration.current(model.migration) : null;
        if (copy && chrome.tabs && chrome.tabs.create) chrome.tabs.create({ url: migration.historyPageOf(copy.id) });
    }

    function wireMigration() {
        const links = { migrationHaveFile: () => dispatch({ type: "haveFile" }), migrationSkip: () => dispatch({ type: "skipExport" }), migrationOpenTab: openOldPage };
        for (const [id, handler] of Object.entries(links)) {
            const link = document.getElementById(id);
            if (link) link.addEventListener("click", event => { if (event && event.preventDefault) event.preventDefault(); handler(); });
        }
        const choose = document.getElementById("migrationChooseFile");
        if (choose) choose.addEventListener("click", () => { pickExportFile(); });
        const input = document.getElementById("migrationFileInput");
        if (input) {
            input.addEventListener("change", () => {
                const file = input.files && input.files[0];
                if (file) importExportFile(file);
                input.value = "";
            });
        }
        const remove = document.getElementById("migrationRemove");
        if (remove) remove.addEventListener("click", removeCopy);
        const turnOn = document.getElementById("migrationTurnOn");
        if (turnOn) turnOn.addEventListener("click", turnOnCopy);
        if (chrome.management) {
            if (chrome.management.onUninstalled) chrome.management.onUninstalled.addListener(id => dispatch({ type: "removed", id }));
            if (chrome.management.onEnabled) chrome.management.onEnabled.addListener(info => dispatch({ type: "enabled", id: info && info.id, enabled: true }));
            if (chrome.management.onDisabled) chrome.management.onDisabled.addListener(info => dispatch({ type: "enabled", id: info && info.id, enabled: false }));
        }
        watchDownloads();
    }

    document.addEventListener("DOMContentLoaded", async function() {
        const uaData = navigator.userAgentData;
        model.browser = guide.detectBrowser(uaData && uaData.brands, navigator.userAgent);
        if (await tabsLookVivaldi()) model.browser = "vivaldi";
        const manifest = chrome.runtime.getManifest ? chrome.runtime.getManifest() : {};
        model.version = String(manifest.version || "");
        const stored = await storageGet([LANGUAGE_KEY, "apiKey"]);
        const uiLanguage = chrome.i18n && chrome.i18n.getUILanguage ? chrome.i18n.getUILanguage() : "en";
        model.language = stored[LANGUAGE_KEY] && strings[stored[LANGUAGE_KEY]] ? stored[LANGUAGE_KEY] : i18n.pickLanguage([uiLanguage], Object.keys(strings));
        const input = document.getElementById("apiKeyInput");
        if (input && stored.apiKey) input.value = stored.apiKey;
        const select = document.getElementById("languageSelect");
        if (select) fillLanguages(select);
        render();
        const save = document.getElementById("saveButton");
        if (save) save.addEventListener("click", () => { saveKey(); });
        const close = document.getElementById("closeButton");
        if (close) close.addEventListener("click", () => { window.close(); });
        wireMigration();
        checkBackend();
        checkCdm();
        model.migration = migration.startMigration(await findOldCopies());
        renderMigration();
    });
})();
