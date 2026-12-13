(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorMigration = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    "use strict";
    const EXTENSION_NAME = "Decrypt Labs - KeyXtractor";
    const HISTORY_PAGE = "ui/history.html";
    const EXPORT_FILE = /^Decrypt_Labs_Keys_History_.*\.json$/i;
    const STEPS = ["export", "import", "remove"];

    function text(value) {
        return typeof value === "string" ? value : "";
    }

    function compareVersions(a, b) {
        const left = text(a).split(".").map(Number);
        const right = text(b).split(".").map(Number);
        for (let i = 0; i < Math.max(left.length, right.length); i++) {
            const x = left[i] || 0;
            const y = right[i] || 0;
            if (x !== y) return x < y ? -1 : 1;
        }
        return 0;
    }

    function oldCopiesOf(extensions, selfId) {
        return (Array.isArray(extensions) ? extensions : [])
            .filter(entry => entry && typeof entry === "object" && entry.name === EXTENSION_NAME && text(entry.id) && entry.id !== selfId)
            .map(entry => ({ id: entry.id, version: text(entry.version), enabled: entry.enabled !== false }))
            .sort((a, b) => compareVersions(b.version, a.version));
    }

    function historyPageOf(id) {
        return `chrome-extension://${id}/${HISTORY_PAGE}`;
    }

    function basenameOf(path) {
        return text(path).split(/[\\/]/).pop();
    }

    function isHistoryExport(filename) {
        return EXPORT_FILE.test(basenameOf(filename));
    }

    function startMigration(copies) {
        const list = Array.isArray(copies) ? copies.slice() : [];
        return { copies: list, index: 0, step: list.length ? "export" : "done", file: "", imported: false, added: 0, duplicates: 0, problem: false, cancelled: false, removed: [] };
    }

    function current(state) {
        return state && state.copies[state.index] || null;
    }

    function stepIndex(state) {
        return STEPS.indexOf(state.step);
    }

    function advance(state, event) {
        const next = { ...state, removed: state.removed.slice() };
        const type = event && event.type;
        if (type === "exported" && (state.step === "export" || state.step === "import")) {
            next.file = basenameOf(event.file);
            next.step = "import";
            next.problem = false;
        } else if (type === "haveFile" && state.step === "export") {
            next.step = "import";
            next.file = "";
        } else if (type === "skipExport" && state.step === "export") {
            next.step = "remove";
        } else if (type === "imported" && state.step === "import") {
            next.imported = true;
            next.added = Number(event.added) || 0;
            next.duplicates = Number(event.duplicates) || 0;
            next.problem = false;
            next.step = "remove";
        } else if (type === "importProblem" && state.step === "import") {
            next.problem = true;
        } else if (type === "removeCancelled" && state.step === "remove") {
            next.cancelled = true;
        } else if (type === "enabled") {
            const position = state.copies.findIndex(copy => copy.id === text(event.id));
            if (position < 0) return state;
            next.copies = state.copies.map((copy, i) => i === position ? { ...copy, enabled: Boolean(event.enabled) } : copy);
        } else if (type === "removed") {
            const position = state.copies.findIndex(copy => copy.id === text(event.id));
            if (position < 0) return state;
            next.removed.push(state.copies[position]);
            next.copies = state.copies.filter((copy, i) => i !== position);
            if (position < state.index) {
                next.index = state.index - 1;
            } else if (position === state.index) {
                Object.assign(next, { file: "", imported: false, added: 0, duplicates: 0, problem: false, cancelled: false });
                next.step = next.copies[next.index] ? "export" : "done";
            }
        }
        return next;
    }

    return { EXTENSION_NAME, STEPS, compareVersions, oldCopiesOf, historyPageOf, basenameOf, isHistoryExport, startMigration, current, stepIndex, advance };
});
