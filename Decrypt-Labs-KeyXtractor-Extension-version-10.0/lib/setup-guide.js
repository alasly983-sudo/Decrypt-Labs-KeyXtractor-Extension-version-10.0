(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorSetupGuide = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const BROWSERS = Object.freeze({
        brave: { name: "Brave", page: "brave://extensions", method: "drag" },
        edge: { name: "Microsoft Edge", page: "edge://extensions", method: "drag" },
        opera: { name: "Opera", page: "opera://extensions", method: "drag", button: "cube" },
        vivaldi: { name: "Vivaldi", page: "vivaldi://extensions", method: "drag" },
        yandex: { name: "Yandex Browser", page: "browser://extensions", method: "drag" },
        chrome: { name: "Google Chrome", page: "chrome://extensions", method: "drag" },
        chromium: { name: "Chromium", page: "chrome://extensions", method: "drag" },
    });
    const UNKNOWN = { name: "", page: "chrome://extensions", method: "drag" };
    const BRAND_IDS = [
        ["brave", /^brave$/i],
        ["edge", /^microsoft edge$/i],
        ["opera", /^opera/i],
        ["vivaldi", /^vivaldi$/i],
        ["yandex", /^yandex/i],
        ["chrome", /^google chrome$/i],
    ];
    const AGENT_IDS = [
        ["edge", /\bEdg(?:e|A|iOS)?\//],
        ["opera", /\bOPR\//],
        ["vivaldi", /\bVivaldi\//],
        ["yandex", /\bYaBrowser\//],
        ["brave", /\bBrave\b/],
        ["chrome", /\bChrome\//],
        ["chromium", /\bChromium\b/],
    ];
    const OS_NAMES = Object.freeze({ windows: "Windows", macos: "macOS", linux: "Linux", chromeos: "ChromeOS", android: "Android" });
    const SELECTABLE = Object.freeze(["chrome", "brave", "edge", "opera", "vivaldi", "chromium"]);
    const EDGE_PAGE = Object.freeze({ layout: "edge", devMode: "sidebarBottom", loadUnpacked: "topRightButtons" });
    const CHROMIUM_PAGE = Object.freeze({ layout: "chromium", devMode: "topRight", loadUnpacked: "topLeftButtons" });
    const MENUS = Object.freeze({
        chrome: { button: "dots", side: "right", path: "manage" },
        brave: { button: "lines", side: "right", path: "manage" },
        edge: { button: "dots", side: "right", path: "manage" },
        opera: { button: "operaLogo", side: "left", path: "opera" },
        vivaldi: { button: "vivaldiLogo", side: "left", path: "vivaldi" },
        chromium: { button: "dots", side: "right", path: "manage" },
    });
    const MAC_MENUS = Object.freeze({
        opera: { button: "menuBar", side: "bar", path: "operaMac" },
        vivaldi: { button: "menuBar", side: "bar", path: "vivaldiMac" },
    });

    function text(value) {
        return typeof value === "string" ? value : "";
    }

    function detectBrowser(brands, userAgent) {
        const names = (Array.isArray(brands) ? brands : []).map(entry => text(entry && entry.brand)).filter(Boolean);
        for (const [id, pattern] of BRAND_IDS) {
            if (names.some(name => pattern.test(name))) return id;
        }
        if (names.some(name => /^chromium$/i.test(name))) return "chromium";
        const agent = text(userAgent);
        for (const [id, pattern] of AGENT_IDS) {
            if (pattern.test(agent)) return id;
        }
        return "unknown";
    }

    function browserName(id) {
        return (BROWSERS[id] || UNKNOWN).name;
    }

    function extensionsPageFor(id) {
        return (BROWSERS[id] || UNKNOWN).page;
    }

    function installMethodFor(id) {
        return (BROWSERS[id] || UNKNOWN).method;
    }

    function toolbarButtonFor(id) {
        return (BROWSERS[id] || UNKNOWN).button || "puzzle";
    }

    function detectOs(platform, userAgent) {
        const hint = text(platform).toLowerCase();
        if (hint.startsWith("win")) return "windows";
        if (hint === "macos" || hint === "mac os" || hint === "mac") return "macos";
        if (hint.replace(/\s/g, "") === "chromeos") return "chromeos";
        if (hint === "android") return "android";
        if (hint === "linux") return "linux";
        const agent = text(userAgent);
        if (/Windows/.test(agent)) return "windows";
        if (/Mac OS X|Macintosh/.test(agent)) return "macos";
        if (/CrOS/.test(agent)) return "chromeos";
        if (/Android/.test(agent)) return "android";
        if (/Linux|X11/.test(agent)) return "linux";
        return "unknown";
    }

    function osName(id) {
        return OS_NAMES[id] || "";
    }

    function folderPathFrom(href, os) {
        let url;
        try {
            url = new URL(text(href));
        } catch (_) {
            return "";
        }
        if (url.protocol !== "file:") return "";
        let folder;
        try {
            folder = decodeURIComponent(url.pathname);
        } catch (_) {
            folder = url.pathname;
        }
        folder = folder.replace(/\/[^/]*$/, "");
        const host = url.hostname && url.hostname !== "localhost" ? url.hostname : "";
        if (os === "windows") {
            if (host) return "\\\\" + host + folder.replace(/\//g, "\\");
            return folder.replace(/^\/([A-Za-z]:)/, "$1").replace(/\//g, "\\");
        }
        return host ? "//" + host + folder : folder;
    }

    function selectableFor(id) {
        if (SELECTABLE.includes(id)) return id;
        if (id && BROWSERS[id]) return "chromium";
        return "chrome";
    }

    function menuFor(id, os) {
        const mac = os === "macos" ? MAC_MENUS[id] : null;
        return { ...(mac || MENUS[id] || MENUS.chromium) };
    }

    function launcherHrefFromHash(hash) {
        const match = /(?:^#|&)from=([^&]*)/.exec(text(hash));
        if (!match) return "";
        let href;
        try {
            href = decodeURIComponent(match[1]);
        } catch (_) {
            return "";
        }
        return /^file:\/\//i.test(href) ? href : "";
    }

    function pageOf(id) {
        return id === "edge" ? EDGE_PAGE : CHROMIUM_PAGE;
    }

    function pageLayout(id) {
        return pageOf(id).layout;
    }

    function devModeLocation(id) {
        return pageOf(id).devMode;
    }

    function loadUnpackedLocation(id) {
        return pageOf(id).loadUnpacked;
    }

    return { detectBrowser, browserName, extensionsPageFor, installMethodFor, toolbarButtonFor, detectOs, osName, folderPathFrom, launcherHrefFromHash, selectableFor, pageLayout, devModeLocation, loadUnpackedLocation, menuFor, BROWSERS, SELECTABLE };
});
