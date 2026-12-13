(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorBackendErrors = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    "use strict";

    const STEPS = {
        "/wv-build": "challenge",
        "/pr-build": "challenge",
        "/wv-decrypt": "keys",
        "/pr-decrypt": "keys",
        "/ck-decrypt-license": "keys",
    };
    const CODE = /^(E\d{4}|ERR_\d+(?:_\d+)?)$/;
    const KEY_HEADER = "decrypt-labs-api-key";
    const CLAIM_HEADER = "x-nonce";
    const WITHHELD = "[withheld]";
    const REPORT_VERSION = 1;
    const IGNORED = "ignore";
    const SUMMARY_LIMIT = 300;
    const REPEAT_MS = 60000;

    function text(value) {
        if (typeof value === "string") return value;
        return value === undefined || value === null ? "" : String(value);
    }

    function stepOf(endpoint) {
        const path = text(endpoint);
        if (STEPS[path]) return STEPS[path];
        return /-build$/.test(path) ? "challenge" : "keys";
    }

    function siteOf(url) {
        try {
            return new URL(text(url)).hostname;
        } catch {
            return "";
        }
    }

    function shorten(line) {
        return line.length > SUMMARY_LIMIT ? `${line.slice(0, SUMMARY_LIMIT - 1)}…` : line;
    }

    function summariseBody(body) {
        const raw = text(body).trim();
        if (!raw) return "";
        try {
            const json = JSON.parse(raw);
            if (json && typeof json === "object") {
                const detail = json.detail ?? json.error ?? json.message ?? json.msg;
                return shorten(typeof detail === "string" ? detail : JSON.stringify(json));
            }
        } catch {}
        const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
        const plain = title
            ? title[1]
            : raw.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
        return shorten(plain.replace(/\s+/g, " ").trim());
    }

    function isNetworkError(error) {
        const name = error && typeof error === "object" ? text(error.name) : "";
        const message = error && typeof error === "object" ? text(error.message) : text(error);
        return name === "TypeError" || /failed to fetch|network|load failed|ERR_[A-Z_]+/i.test(message);
    }

    function safeHeaders(headers) {
        const safe = {};
        if (!headers || typeof headers !== "object") return safe;
        for (const [name, value] of Object.entries(headers)) {
            const key = text(name).trim().toLowerCase();
            if (!key || key === KEY_HEADER) continue;
            safe[key] = key === CLAIM_HEADER ? WITHHELD : text(value);
        }
        return safe;
    }

    function httpLine(record) {
        const status = record && record.status ? `HTTP ${record.status}` : "";
        const reason = record ? text(record.statusText) : "";
        return [status, reason].filter(Boolean).join(" ");
    }

    function describeFailure(failure) {
        const f = failure && typeof failure === "object" ? failure : {};
        const base = {
            step: stepOf(f.endpoint),
            endpoint: text(f.endpoint),
            site: siteOf(f.site),
            time: typeof f.time === "number" ? f.time : Date.now(),
            code: "",
            status: 0,
            statusText: "",
            payload: f.payload === undefined ? null : f.payload,
            requestHeaders: safeHeaders(f.headers),
            reply: "",
        };
        if (f.tamper) return { ...base, kind: "tamper", text: "" };
        const json = f.json && typeof f.json === "object" ? f.json : null;
        if (json && json.message === "failed") {
            const detail = text(json.Error ?? json.error ?? json.msg);
            if (detail === IGNORED) return null;
            const code = CODE.test(detail) ? detail : "";
            return {
                ...base,
                kind: code ? "code" : "message",
                text: detail,
                code,
                status: Number(f.status) || 200,
                statusText: text(f.statusText),
                reply: text(f.body),
            };
        }
        if (f.error !== undefined && f.error !== null) {
            const message = f.error && typeof f.error === "object" ? text(f.error.message) : text(f.error);
            return { ...base, kind: isNetworkError(f.error) ? "network" : "message", text: message };
        }
        return {
            ...base,
            kind: "http",
            text: summariseBody(f.body),
            status: Number(f.status) || 0,
            statusText: text(f.statusText),
            reply: text(f.body),
        };
    }

    function repeatKey(tabId, record) {
        const tab = Number.isInteger(tabId) ? tabId : "?";
        return `${tab}|${record.step}|${record.kind}|${record.status || 0}|${record.text}`;
    }

    function isRepeat(lastTime, now, windowMs = REPEAT_MS) {
        return typeof lastTime === "number" && now - lastTime < windowMs;
    }

    function linkParts(message) {
        const source = text(message);
        const parts = [];
        let last = 0;
        for (const match of source.matchAll(/https?:\/\/[^\s<>"'`]+/g)) {
            let url = match[0];
            const trailing = /[.,;:!?)\]]+$/.exec(url);
            if (trailing) url = url.slice(0, -trailing[0].length);
            if (match.index > last) parts.push({ text: source.slice(last, match.index) });
            parts.push({ url });
            last = match.index + url.length;
        }
        if (last < source.length) parts.push({ text: source.slice(last) });
        return parts;
    }

    function detailsText(record, extra) {
        const r = record && typeof record === "object" ? record : {};
        const e = extra && typeof extra === "object" ? extra : {};
        const lines = [`Decrypt Labs - KeyXtractor${e.version ? ` ${e.version}` : ""}`];
        if (e.browser) lines.push(`Browser: ${e.browser}`);
        if (r.time) lines.push(`When: ${new Date(r.time).toISOString()}`);
        if (r.site) lines.push(`Site: ${r.site}`);
        if (r.endpoint) lines.push(`Request: ${r.endpoint}`);
        lines.push(`Step: ${text(r.step)}`, `Kind: ${text(r.kind)}`);
        const http = httpLine(r);
        if (http) lines.push(http);
        if (r.code) lines.push(`Code: ${r.code}`);
        if (r.text) lines.push("", r.text);
        const headers = Object.entries(r.requestHeaders || {});
        if (headers.length) lines.push("", "Request headers:", ...headers.map(([name, value]) => `${name}: ${value}`));
        if (e.withBody === false) return lines.join("\n");
        if (r.payload !== undefined && r.payload !== null && r.payload !== "") {
            lines.push("", "Request body:", typeof r.payload === "string" ? r.payload : JSON.stringify(r.payload, null, 2));
        }
        if (r.reply) lines.push("", "Response body:", r.reply);
        return lines.join("\n");
    }

    function reportBody(record, extra) {
        const r = record && typeof record === "object" ? record : {};
        const e = extra && typeof extra === "object" ? extra : {};
        let payload = r.payload;
        if (typeof payload === "string") {
            try {
                payload = JSON.parse(payload);
            } catch {
                payload = null;
            }
        }
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) payload = null;
        return {
            v: REPORT_VERSION,
            extension: { version: text(e.version), browser: text(e.browser) },
            record: {
                kind: text(r.kind),
                step: text(r.step),
                endpoint: text(r.endpoint),
                site: text(r.site),
                time: typeof r.time === "number" ? r.time : 0,
                text: text(r.text),
                code: text(r.code),
                status: Number.isInteger(r.status) ? r.status : 0,
                statusText: text(r.statusText),
                payload,
                reply: text(r.reply),
                requestHeaders: safeHeaders(r.requestHeaders),
            },
        };
    }

    const HINT_KEYS = { code: "hintCode", message: "hintMessage", http: "hintHttp", network: "hintNetwork", tamper: "hintTamper" };
    const SAID_KEYS = { http: "saidEdge", network: "saidBrowser" };
    const CONTACT_MARK = "\u0000";

    function present(record, t, options) {
        const r = record && typeof record === "object" ? record : {};
        const o = options && typeof options === "object" ? options : {};
        const words = r.kind === "tamper" ? "" : (r.kind === "http" ? [httpLine(r), text(r.text)].filter(Boolean).join("\n") : text(r.text));
        const hintText = t(HINT_KEYS[r.kind] || "hintMessage", { code: r.code, status: r.status, contact: CONTACT_MARK });
        const hint = [];
        text(hintText).split(CONTACT_MARK).forEach((piece, index) => {
            if (index > 0) hint.push({ url: text(o.contactUrl), label: text(o.contact) || text(o.contactUrl) });
            if (piece) hint.push({ text: piece });
        });
        return {
            kind: text(r.kind),
            code: text(r.code),
            endpoint: text(r.endpoint),
            time: typeof r.time === "number" ? r.time : 0,
            dir: o.dir === "rtl" ? "rtl" : "ltr",
            title: t(r.step === "challenge" ? "titleChallenge" : "titleKeys"),
            site: r.site ? t("site", { site: r.site }) : "",
            said: words ? t(SAID_KEYS[r.kind] || "saidBackend") : "",
            message: words ? linkParts(words) : [],
            noDetails: !words && r.kind !== "tamper" ? t("noDetails") : "",
            hint,
            copy: t("copy"),
            copied: t("copied"),
            close: t("close"),
            linking: t("linking"),
            linkCopied: t("linkCopied", { contact: text(o.contact) || text(o.contactUrl) }),
            detailsCopiedInstead: t("detailsCopiedInstead", { reason: "{reason}" }),
            reportLink: t("reportLink"),
            copyAll: t("copyAll"),
            details: detailsText(r, { version: o.version, browser: o.browser }),
            shortDetails: detailsText(r, { version: o.version, browser: o.browser, withBody: false }),
        };
    }

    return { STEPS, REPEAT_MS, REPORT_VERSION, describeFailure, repeatKey, isRepeat, linkParts, detailsText, present, reportBody, safeHeaders, summariseBody, siteOf, stepOf, httpLine, isNetworkError };
});
