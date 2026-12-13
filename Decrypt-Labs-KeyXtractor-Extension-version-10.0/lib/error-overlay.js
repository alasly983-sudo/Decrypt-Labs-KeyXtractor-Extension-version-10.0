(function(root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory(root);
    } else if (!root.KeyXtractorErrorOverlay) {
        root.KeyXtractorErrorOverlay = factory(root);
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function(root) {
    "use strict";
    const HOST_TAG = "kx-backend-error";
    const MESSAGE_ACTION = "showBackendError";
    const BRAND = "Decrypt Labs - KeyXtractor";
    const COPIED_MS = 2000;
    const LINK_ACTION = "errorReportLink";
    let current = null;
    const SVG_NS = "http://www.w3.org/2000/svg";
    const MARK_PATHS = [
        ["#1a1a2e", "M28 0H100A28 28 0 0 1 128 28V100A28 28 0 0 1 100 128H28A28 28 0 0 1 0 100V28A28 28 0 0 1 28 0z"],
        ["#2ee6ec", "M47.76 48.74L33.125 34.105L33.125 22.5L40.875 22.5L40.875 30.895L53.24 43.26ZM74.76 43.26L87.125 30.895L87.125 22.5L94.875 22.5L94.875 34.105L80.24 48.74ZM29.25 17a7.75 7.75 0 1 1 15.5 0a7.75 7.75 0 1 1 -15.5 0zM33.75 17a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0 -6.5 0zM83.25 17a7.75 7.75 0 1 1 15.5 0a7.75 7.75 0 1 1 -15.5 0zM87.75 17a3.25 3.25 0 1 0 6.5 0a3.25 3.25 0 1 0 -6.5 0z"],
        ["#3fe9b0", "M39.5 59.5a24.5 24.5 0 1 1 49 0a24.5 24.5 0 1 1 -49 0zM52.25 59.5a11.75 11.75 0 1 0 23.5 0a11.75 11.75 0 1 0 -23.5 0zM55 79.5H73V106.5L64 120L55 106.5ZM72 84h18v9h-18zM72 97.5h12.5v9h-12.5z"],
        ["#2ee6ec", "M56.75 35a7.25 7.25 0 1 1 14.5 0a7.25 7.25 0 1 1 -14.5 0z"],
        ["#1a1a2e", "M61 35a3 3 0 1 1 6 0a3 3 0 1 1 -6 0z"],
    ];
    const CSS = [
        ':host { all: initial; position: fixed; top: 16px; right: 16px; z-index: 2147483647; display: block; width: min(460px, calc(100vw - 32px)); font-family: "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif; font-size: 14px; line-height: 1.5; color: #ffffff; direction: ltr; text-align: start; }',
        ':host([dir="rtl"]) { right: auto; left: 16px; direction: rtl; }',
        '.card { background: #1a1a2e; border: 1px solid rgba(224, 82, 82, 0.7); border-radius: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55); padding: 14px 16px; }',
        '.head { display: flex; align-items: flex-start; gap: 10px; }',
        '.mark { flex: none; width: 32px; height: 32px; border-radius: 7px; }',
        '.titles { flex: 1; min-width: 0; }',
        '.brand { color: #aab4c6; font-size: 12px; }',
        '.title { font-size: 16px; font-weight: 700; color: #ffffff; }',
        '.x { flex: none; border: 0; background: transparent; color: #aab4c6; font-size: 22px; line-height: 1; cursor: pointer; padding: 0 2px; font-family: inherit; }',
        '.x:hover { color: #ffffff; }',
        '.meta { margin: 8px 0 0; color: #aab4c6; font-size: 12px; overflow-wrap: anywhere; }',
        '.said { margin: 10px 0 4px; color: #d6d9e0; font-size: 13px; }',
        '.message { margin: 0; padding: 10px 12px; border-radius: 8px; background: #2f3e57; border: 1px solid rgba(255, 255, 255, 0.14); font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 160px; overflow: auto; user-select: text; direction: ltr; text-align: left; }',
        '.message a, .hint a { color: #7cc7ff; }',
        '.hint { margin: 10px 0 0; color: #d6d9e0; font-size: 13px; }',
        '.buttons { display: flex; align-items: center; gap: 10px; margin-top: 12px; flex-wrap: wrap; }',
        'button.copy { border: 0; border-radius: 8px; padding: 8px 14px; font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1; color: #ffffff; background: #3498db; cursor: pointer; }',
        'button.copy:hover { background: #2980b9; }',
        'button.close { border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 8px; padding: 8px 14px; font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1; color: #e0e0e0; background: rgba(255, 255, 255, 0.08); cursor: pointer; }',
        'button.close:hover { background: rgba(255, 255, 255, 0.16); }',
        '.status { color: #aab4c6; font-size: 12px; }',
        '.link { margin-top: 10px; font-size: 13px; overflow-wrap: anywhere; }',
        '.link .linklabel { color: #aab4c6; margin-right: 6px; }',
        'button[disabled] { opacity: 0.6; cursor: default; }',
    ].join("\n");

    function doc() {
        return root.document || null;
    }

    function clear(node) {
        while (node.firstChild) node.removeChild(node.firstChild);
    }

    function str(value) {
        return typeof value === "string" ? value : (value === undefined || value === null ? "" : String(value));
    }

    function el(tag, className, textContent) {
        const node = doc().createElement(tag);
        if (className) node.className = className;
        if (textContent !== undefined) node.textContent = textContent;
        return node;
    }

    function link(url, label) {
        const anchor = doc().createElement("a");
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = label || url;
        return anchor;
    }

    function runs(parent, parts) {
        for (const part of Array.isArray(parts) ? parts : []) {
            if (part && part.url) parent.appendChild(link(part.url, part.label));
            else parent.appendChild(doc().createTextNode(part && typeof part.text === "string" ? part.text : ""));
        }
    }

    function mark() {
        const svg = doc().createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 128 128");
        svg.setAttribute("class", "mark");
        svg.setAttribute("aria-hidden", "true");
        for (const [fill, d] of MARK_PATHS) {
            const path = doc().createElementNS(SVG_NS, "path");
            path.setAttribute("fill", fill);
            path.setAttribute("d", d);
            svg.appendChild(path);
        }
        return svg;
    }

    function style(shadow) {
        try {
            if (typeof root.CSSStyleSheet === "function" && "adoptedStyleSheets" in shadow) {
                const sheet = new root.CSSStyleSheet();
                sheet.replaceSync(CSS);
                shadow.adoptedStyleSheets = [sheet];
                return;
            }
        } catch {}
        shadow.appendChild(el("style", "", CSS));
    }

    function when(time) {
        if (typeof time !== "number") return "";
        try {
            return new Date(time).toLocaleTimeString();
        } catch {
            return "";
        }
    }

    function legacyCopy(shadow, details) {
        const area = el("textarea", "", details);
        shadow.appendChild(area);
        area.select();
        doc().execCommand("copy");
        shadow.removeChild(area);
    }

    async function copyText(shadow, details, status, label) {
        try {
            const clipboard = root.navigator && root.navigator.clipboard;
            if (clipboard && typeof clipboard.writeText === "function") await clipboard.writeText(details);
            else legacyCopy(shadow, details);
        } catch {
            try {
                legacyCopy(shadow, details);
            } catch {
                return;
            }
        }
        status.textContent = label || "";
        if (status.textContent === (label || "")) root.setTimeout(() => { if (status.textContent === label) status.textContent = ""; }, COPIED_MS * (label && label.length > 40 ? 4 : 1));
    }

    function askForLink(record) {
        const chrome = root.chrome;
        if (!chrome || !chrome.runtime || typeof chrome.runtime.sendMessage !== "function") return Promise.resolve(null);
        return new Promise(resolve => {
            try {
                chrome.runtime.sendMessage({ action: LINK_ACTION, record }, reply => resolve(reply && typeof reply === "object" ? reply : null));
            } catch {
                resolve(null);
            }
        });
    }

    function showLink(shadow, card, url) {
        const box = shadow.querySelector(".card");
        if (!box) return;
        let row = shadow.querySelector(".link");
        if (!row) row = box.appendChild(el("div", "link"));
        clear(row);
        row.appendChild(el("span", "linklabel", card.reportLink || "Report link:"));
        row.appendChild(link(url, url));
    }

    async function onCopy(shadow, card, record, status, button) {
        button.disabled = true;
        status.textContent = card.linking || "";
        const answer = await askForLink(record);
        button.disabled = false;
        if (answer && typeof answer.url === "string" && answer.url) {
            showLink(shadow, card, answer.url);
            await copyText(shadow, answer.url, status, card.linkCopied || card.copied);
            return;
        }
        const reason = answer ? str(answer.refused || answer.unreachable || answer.reason) : "";
        const words = record && typeof record === "object" ? str(record.text).trim() : "";
        const simple = Boolean(answer) && typeof answer.refused === "string" && words !== "" && answer.refused.trim() === words;
        if (simple) offerWhole(shadow, card, status);
        await copyText(shadow, simple ? (card.shortDetails || card.details) : card.details, status, str(card.detailsCopiedInstead || card.copied).replace("{reason}", reason || "no answer"));
    }

    function offerWhole(shadow, card, status) {
        const buttons = shadow.querySelector(".buttons");
        if (!buttons || shadow.querySelector("button.all")) return;
        const all = el("button", "close all", card.copyAll || "Copy full details");
        all.type = "button";
        all.addEventListener("click", () => { copyText(shadow, card.details, status, card.copied); });
        buttons.appendChild(all);
    }

    function hide() {
        const document = doc();
        const host = document && document.querySelector(HOST_TAG);
        if (host && host.parentNode) host.parentNode.removeChild(host);
        return Boolean(host);
    }

    function show(card, record) {
        const c = card && typeof card === "object" ? card : {};
        const document = doc();
        if (!document || !document.documentElement) return false;
        current = { card: c, record: record && typeof record === "object" ? record : null };
        let host = document.querySelector(HOST_TAG);
        if (!host) {
            host = document.createElement(HOST_TAG);
            host.attachShadow({ mode: "open" });
        }
        const shadow = host.shadowRoot;
        clear(shadow);
        style(shadow);
        host.setAttribute("dir", c.dir === "rtl" ? "rtl" : "ltr");
        host.setAttribute("role", "alert");

        const box = el("div", "card");
        const head = el("div", "head");
        head.appendChild(mark());
        const titles = el("div", "titles");
        titles.appendChild(el("div", "brand", BRAND));
        titles.appendChild(el("div", "title", c.title || ""));
        head.appendChild(titles);
        const x = el("button", "x", "×");
        x.type = "button";
        x.setAttribute("aria-label", c.close || "Close");
        x.addEventListener("click", hide);
        head.appendChild(x);
        box.appendChild(head);

        const meta = [c.site, c.endpoint, when(c.time)].filter(Boolean).join(" · ");
        if (meta) box.appendChild(el("div", "meta", meta));
        const messageParts = Array.isArray(c.message) ? c.message : [];
        if (messageParts.length) {
            if (c.said) box.appendChild(el("div", "said", c.said));
            const message = el("pre", "message");
            runs(message, messageParts);
            box.appendChild(message);
        } else if (c.noDetails) {
            box.appendChild(el("div", "said", c.noDetails));
        }
        if (Array.isArray(c.hint) && c.hint.length) {
            const hint = el("div", "hint");
            runs(hint, c.hint);
            box.appendChild(hint);
        }

        const buttons = el("div", "buttons");
        const status = el("span", "status", "");
        if (c.details) {
            const copyButton = el("button", "copy", c.copy || "Copy details");
            copyButton.type = "button";
            copyButton.addEventListener("click", () => { onCopy(shadow, c, current ? current.record : null, status, copyButton); });
            buttons.appendChild(copyButton);
        }
        const closeButton = el("button", "close", c.close || "Close");
        closeButton.type = "button";
        closeButton.addEventListener("click", hide);
        buttons.appendChild(closeButton);
        buttons.appendChild(status);
        box.appendChild(buttons);
        shadow.appendChild(box);

        const fullscreen = document.fullscreenElement;
        const parent = fullscreen && fullscreen.tagName !== "VIDEO" ? fullscreen : document.documentElement;
        if (host.parentNode !== parent) parent.appendChild(host);
        return true;
    }

    function listen() {
        const chrome = root.chrome;
        if (!chrome || !chrome.runtime || !chrome.runtime.onMessage) return false;
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (!message || message.action !== MESSAGE_ACTION) return false;
            sendResponse({ shown: show(message.card, message.record) });
            return false;
        });
        return true;
    }

    const listening = listen();
    return { HOST_TAG, MESSAGE_ACTION, LINK_ACTION, show, hide, listening };
});
