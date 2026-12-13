(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorHistoryImport = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const HEX = /^[0-9a-f]+$/;
    const KEY_LINE = /^(?:--key\s+)?([0-9a-fA-F]+):([0-9a-fA-F]+)$/;

    function text(value) {
        return typeof value === "string" ? value.trim() : "";
    }

    function lines(value) {
        const list = Array.isArray(value) ? value : (typeof value === "string" ? value.split("\n") : []);
        return list.map(item => text(item)).filter(Boolean);
    }

    function keyPair(item) {
        let kid = "";
        let key = "";
        if (item && typeof item === "object") {
            kid = text(item.kid);
            key = text(item.key || item.k);
        } else if (typeof item === "string") {
            const match = item.trim().match(KEY_LINE);
            if (!match) return null;
            kid = match[1];
            key = match[2];
        } else {
            return null;
        }
        kid = kid.toLowerCase();
        key = key.toLowerCase();
        if (!HEX.test(kid) || !HEX.test(key)) return null;
        return `${kid}:${key}`;
    }

    function keyPairsOf(value) {
        const items = Array.isArray(value) ? value : lines(value);
        return items.map(keyPair).filter(Boolean);
    }

    function isExportRecord(value) {
        return Boolean(value) && typeof value === "object" && !Array.isArray(value)
            && ("keys" in value || "videoTitle" in value || "initData" in value || "initDataList" in value);
    }

    function parseExportText(fileText) {
        let data;
        try {
            data = JSON.parse(fileText);
        } catch (_) {
            return { records: [], problem: "The file is not JSON." };
        }
        if (isExportRecord(data)) return { records: [data], problem: null };
        if (!Array.isArray(data)) return { records: [], problem: "The file is not a KeyXtractor history export." };
        if (data.length === 0) return { records: [], problem: "The file holds no entries." };
        if (!data.some(isExportRecord)) return { records: [], problem: "The file is not a KeyXtractor history export." };
        return { records: data, problem: null };
    }

    function fingerprintOf(entry) {
        const source = entry && typeof entry === "object" ? entry : {};
        const pairs = keyPairsOf(source.keys).slice().sort();
        return `${text(source.url)}|${text(source.pssh)}|${pairs.join(",")}`;
    }

    function recordToEntry(record, options) {
        if (!isExportRecord(record)) return null;
        const pairs = keyPairsOf(record.keys);
        if (!pairs.length) return null;
        const now = text(options && options.now) || new Date().toISOString();
        const psshLines = lines(record.initDataList);
        const pssh = psshLines.length ? psshLines.join("\n") : text(record.initData);
        const entry = {
            url: text(record.videoUrl),
            title: text(record.videoTitle),
            pssh,
            streamUrl: lines(record.manifests).join("\n"),
            otherStreamUrl: lines(record.otherManifests).join("\n"),
            keys: pairs.map(pair => `--key ${pair}`).join("\n"),
            decryptionMethod: text(record.type),
            timestamp: now,
            time: "",
            extractionId: "",
            imported: { at: now, file: text(options && options.fileName), exportedAt: text(record.lastUpdated) },
        };
        entry.extractionId = "import:" + fingerprintOf(entry);
        return entry;
    }

    function mergeImport(history, records, options) {
        const kept = Array.isArray(history) ? history : [];
        const seen = new Set(kept.map(fingerprintOf));
        const batch = [];
        let added = 0;
        let duplicates = 0;
        let unreadable = 0;
        const list = Array.isArray(records) ? records.slice().reverse() : [];
        for (const record of list) {
            const entry = recordToEntry(record, options);
            if (!entry) {
                unreadable += 1;
                continue;
            }
            const print = fingerprintOf(entry);
            if (seen.has(print)) {
                duplicates += 1;
                continue;
            }
            seen.add(print);
            batch.push(entry);
            added += 1;
        }
        return { history: kept.concat(batch), added, duplicates, unreadable };
    }

    function isImported(entry) {
        return Boolean(entry && typeof entry === "object" && entry.imported);
    }

    function partition(history) {
        const own = [];
        const imported = [];
        (Array.isArray(history) ? history : []).forEach((entry, index) => {
            (isImported(entry) ? imported : own).push({ entry, index });
        });
        return { own, imported };
    }

    return {
        parseExportText,
        recordToEntry,
        fingerprintOf,
        mergeImport,
        partition,
        isImported,
        keyPairsOf,
    };
});
