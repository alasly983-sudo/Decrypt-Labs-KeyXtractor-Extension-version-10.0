(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorHistorySearch = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const FIELDS = ["title", "url", "pssh", "streamUrl", "otherStreamUrl", "keys", "decryptionMethod"];

    function text(value) {
        return typeof value === "string" ? value : "";
    }

    function searchTerms(query) {
        const words = text(query).toLowerCase().split(/\s+/).filter(Boolean);
        return Array.from(new Set(words));
    }

    function searchableText(entry) {
        const source = entry && typeof entry === "object" ? entry : {};
        const parts = FIELDS.map(field => text(source[field]));
        if (source.imported && typeof source.imported === "object") {
            parts.push(text(source.imported.file), text(source.imported.exportedAt));
        }
        return parts.join("\n").toLowerCase();
    }

    function entryMatches(entry, terms) {
        if (!terms || !terms.length) return true;
        const haystack = searchableText(entry);
        return terms.every(term => haystack.includes(term));
    }

    function filterItems(items, terms) {
        return (Array.isArray(items) ? items : []).filter(item => entryMatches(item && item.entry, terms));
    }

    function escapeHtml(value) {
        return text(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function escapeRegExp(value) {
        return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function highlightHtml(value, terms) {
        const source = text(value);
        if (!source) return "";
        const words = (terms || []).filter(Boolean);
        if (!words.length) return escapeHtml(source);
        const ranges = [];
        for (const word of words) {
            const pattern = new RegExp(escapeRegExp(word), "gi");
            let match;
            while ((match = pattern.exec(source)) !== null) {
                ranges.push([match.index, match.index + match[0].length]);
                if (!match[0].length) pattern.lastIndex += 1;
            }
        }
        ranges.sort((left, right) => left[0] - right[0] || right[1] - left[1]);
        const merged = [];
        for (const range of ranges) {
            const last = merged[merged.length - 1];
            if (last && range[0] <= last[1]) {
                last[1] = Math.max(last[1], range[1]);
            } else {
                merged.push(range.slice());
            }
        }
        let html = "";
        let cursor = 0;
        for (const [start, end] of merged) {
            html += escapeHtml(source.slice(cursor, start)) + '<mark class="search-hit">' + escapeHtml(source.slice(start, end)) + "</mark>";
            cursor = end;
        }
        return html + escapeHtml(source.slice(cursor));
    }

    return {
        searchTerms,
        searchableText,
        entryMatches,
        filterItems,
        escapeHtml,
        highlightHtml,
    };
});
