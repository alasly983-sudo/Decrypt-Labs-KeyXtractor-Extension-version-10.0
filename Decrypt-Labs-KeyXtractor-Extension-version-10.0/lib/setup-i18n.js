(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorSetupI18n = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const PLACEHOLDER = /\{([a-zA-Z0-9_]+)\}/g;

    function normalise(tag) {
        return typeof tag === "string" ? tag.trim().toLowerCase() : "";
    }

    function pickLanguage(candidates, available, fallback) {
        const list = Array.isArray(candidates) ? candidates : (candidates ? [candidates] : []);
        const shipped = (Array.isArray(available) ? available : []).filter(tag => typeof tag === "string");
        const byLower = new Map(shipped.map(tag => [tag.toLowerCase(), tag]));
        for (const candidate of list) {
            const tag = normalise(candidate);
            if (!tag) continue;
            if (byLower.has(tag)) return byLower.get(tag);
            const base = tag.split("-")[0];
            if (byLower.has(base)) return byLower.get(base);
            if (base === "zh" && byLower.has("zh-cn")) return byLower.get("zh-cn");
        }
        return fallback || "en";
    }

    function fill(text, params) {
        const values = params && typeof params === "object" ? params : {};
        return text.replace(PLACEHOLDER, (whole, name) => (name in values ? String(values[name]) : whole));
    }

    function translate(strings, language, key, params) {
        const tables = strings && typeof strings === "object" ? strings : {};
        const table = tables[language] && typeof tables[language] === "object" ? tables[language] : {};
        let text = table[key];
        if (typeof text !== "string") text = tables.en && typeof tables.en === "object" ? tables.en[key] : undefined;
        if (typeof text !== "string") return String(key);
        return fill(text, params);
    }

    function placeholdersOf(text) {
        const names = new Set();
        String(text).replace(PLACEHOLDER, (whole, name) => { names.add(name); return whole; });
        return Array.from(names).sort();
    }

    function missingKeys(strings) {
        const tables = strings && typeof strings === "object" ? strings : {};
        const english = tables.en && typeof tables.en === "object" ? tables.en : {};
        const problems = [];
        for (const [language, table] of Object.entries(tables)) {
            if (language === "en") continue;
            for (const [key, text] of Object.entries(english)) {
                if (typeof (table || {})[key] !== "string") {
                    problems.push({ language, key, problem: "missing" });
                } else if (placeholdersOf(table[key]).join(",") !== placeholdersOf(text).join(",")) {
                    problems.push({ language, key, problem: "placeholders" });
                }
            }
        }
        return problems;
    }

    return { pickLanguage, translate, missingKeys, placeholdersOf, fill };
});
