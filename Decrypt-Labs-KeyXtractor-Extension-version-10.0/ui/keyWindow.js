const MAIN_POPUP_ID = "https://t.me/DecryptLabs";
const popupWidth = 800;
const popupHeight = 600;

const extractionsContainer = document.getElementById('extractions');
const pageSubtitle = document.getElementById('pageSubtitle');
const viewHistoryButton = document.getElementById('viewHistoryButton');
const htmlPopupId = String(new URLSearchParams(window.location.search).get('popupId') || "");
const isMainKeyTab = htmlPopupId === MAIN_POPUP_ID;

function cleanAndSplitUrls(streamUrls) {
    streamUrls = String(streamUrls || "").replace(/^\n+|\n+$/g, "");

    if (streamUrls.includes("\n")) {
        let urls = streamUrls.split("\n");
        let newStreamUrls = [];

        for (let url of urls) {
            if (url.trim() !== "") {
                newStreamUrls.push(url.trim());
            }
        }

        return newStreamUrls;
    }

    return [streamUrls.trim()];
}

function parseKeys(input) {
    const lines = String(input || "").trim().split('\n');
    const result = [];

    lines.forEach(line => {
        const match = line.match(/--key\s+([a-f0-9]+):([a-f0-9]+)/);
        if (match) {
            const kid = match[1];
            const key = match[2];
            result.push({ kid, key });
        }
    });

    return result;
}

function parseAsClearKeys(input) {
    const clearKeyConfig = {};

    const lines = String(input || "").trim().split('\n');

    lines.forEach(line => {
        const match = line.match(/--key\s+([a-f0-9]+):([a-f0-9]+)/);
        if (match) {
            const kid = match[1];
            const key = match[2];
            clearKeyConfig[kid] = key;
        }
    });

    return { clearKeyConfig };
}

function extractHeaders(url) {
    try {
        const parsedUrl = new URL(url);

        const origin = parsedUrl.origin;

        const referer = origin + "/";

        return { origin, referer };
    } catch (error) {
        return { origin: "", referer: "" };
    }
}

function normaliseEntry(source) {
    return {
        url: String(source.url || "").trim(),
        title: String(source.title || "").trim(),
        pssh: String(source.pssh || "").trim(),
        streamUrl: String(source.streamUrl || "").trim(),
        otherStreamUrl: String(source.otherStreamUrl || "").trim(),
        keys: String(source.keys || "").trim(),
        decryptionMethod: String(source.decryptionMethod || ""),
        time: Number.isFinite(source.time) ? source.time : Date.now(),
        extractionId: String(source.extractionId || ""),
    };
}

function entryStreamUrls(entry) {
    const urls = [...cleanAndSplitUrls(entry.streamUrl), ...cleanAndSplitUrls(entry.otherStreamUrl)].filter(Boolean);
    return [...new Set(urls)];
}

function exportJson(entry) {
    const output = KeyXtractorMV3.exportRecord(entry);

    const finalOutput = JSON.stringify(output, null, 2);

    const downloadComponent = document.createElement('a');
    downloadComponent.href = "data:application/octet-stream," + encodeURIComponent(finalOutput);
    downloadComponent.download = `${entry.title}_keys.json`;
    downloadComponent.click();
}

function entryAsText(entry) {
    const others = entry.otherStreamUrl ? `\nOther Url(s) seen on this page: ${entry.otherStreamUrl}` : "";
    return `Video URL: ${entry.url}\nVideo Title: ${entry.title}\nPSSH: ${entry.pssh}\nManifest Url(s): ${entry.streamUrl}${others}\nDecryption Keys: ${entry.keys}\nDecryption Method: ${entry.decryptionMethod}`;
}

function copyEntry(entry, button) {
    navigator.clipboard.writeText(entryAsText(entry)).then(() => {
        const label = button.textContent;
        button.textContent = 'Copied!';
        setTimeout(() => { button.textContent = label; }, 2000);
    }, error => {
    });
}

function openNm3u8Commands(entry) {
    const decryptionKeysValue = entry.keys.replace(/\n/g, " ");
    const streamUrls = entryStreamUrls(entry);
    const headers = extractHeaders(entry.url);

    const n_m3u8dl_re_vod_commands = [];
    const n_m3u8dl_re_live_commands = [];

    for (const url of streamUrls) {
        n_m3u8dl_re_vod_commands.push(`N_m3u8DL-RE "${url}" ${decryptionKeysValue} --header "Origin: ${headers.origin}" --header "Referer: ${headers.referer}" --header="User-Agent: ${navigator.userAgent}" --append-url-params --check-segments-count="false" -mt -M format=mkv --thread-count 64 --save-name "${entry.title}"`);

        n_m3u8dl_re_live_commands.push(`N_m3u8DL-RE "${url}" ${decryptionKeysValue} --header "Origin: ${headers.origin}" --header "Referer: ${headers.referer}" --header="User-Agent: ${navigator.userAgent}" --auto-select --append-url-params --check-segments-count="false" --live-keep-segments="false" --live-pipe-mux --del-after-done --binary-merge --live-real-time-merge --mp4-real-time-decryption -mt -M format=mp4 --thread-count 64 --download-retry-count 100 --save-name "${entry.title}"`);
    }

    const nm3u8dlreWindow = window.open("nm3u8dlrecommands.html", "_blank", `width=${popupWidth},height=${popupHeight}`);
    if (!nm3u8dlreWindow) return;

    nm3u8dlreWindow.onload = function () {
        chrome.runtime.sendMessage({
            action: 'update_nm3u8dlre_commands',
            vodCommands: n_m3u8dl_re_vod_commands,
            liveCommands: n_m3u8dl_re_live_commands
        });
    };
}

function openPlayer(entry) {
    const streamUrls = entryStreamUrls(entry);
    const headers = extractHeaders(entry.url);
    const decryptionKeys = { clearKeys: parseAsClearKeys(entry.keys).clearKeyConfig };

    const playLinksPopupId = Date.now();
    const playLinksWindow = window.open(`player.html?popupId=${playLinksPopupId}`, "_blank");
    if (!playLinksWindow) return;

    playLinksWindow.onload = function () {
        chrome.runtime.sendMessage({
            action: 'set_player_values',
            videoTitle: entry.title,
            streamUrls: streamUrls,
            clearKeyConfig: decryptionKeys,
            headers: headers,
            popupId: playLinksPopupId
        });
    };
}

viewHistoryButton.addEventListener('click', function() {
    window.open('history.html', '_blank', `width=${popupWidth},height=${popupHeight},resizable=yes`);
});

function saveToHistory(entry) {
    chrome.storage.local.get({ history: [] }, function(result) {
        let history = result.history;

        let newEntry = {
            url: entry.url,
            title: entry.title,
            pssh: entry.pssh,
            streamUrl: entry.streamUrl,
            otherStreamUrl: entry.otherStreamUrl,
            keys: entry.keys,
            decryptionMethod: entry.decryptionMethod,
            timestamp: new Date().toISOString(),
            time: entry.time,
            extractionId: entry.extractionId,
        };

        let duplicateIndex = history.findIndex(item =>
            (newEntry.extractionId && item.extractionId === newEntry.extractionId) || (
                item.url === newEntry.url &&
                item.title === newEntry.title &&
                item.pssh === newEntry.pssh &&
                item.streamUrl === newEntry.streamUrl &&
                (item.otherStreamUrl || "") === newEntry.otherStreamUrl &&
                item.keys === newEntry.keys &&
                item.decryptionMethod === newEntry.decryptionMethod
            )
        );

        if (duplicateIndex !== -1) {
            history.splice(duplicateIndex, 1);
        }

        history.unshift(newEntry);

        chrome.storage.local.set({ history: history });
    });
}

const COPY_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="icon-sm">
    <path fill-rule="evenodd" clip-rule="evenodd" d="M7 5C7 3.34315 8.34315 2 10 2H19C20.6569 2 22 3.34315 22 5V14C22 15.6569 20.6569 17 19 17H17V19C17 20.6569 15.6569 22 14 22H5C3.34315 22 2 20.6569 2 19V10C2 8.34315 3.34315 7 5 7H7V5ZM9 7H14C15.6569 7 17 8.34315 17 10V15H19C19.5523 15 20 14.5523 20 14V5C20 4.44772 19.5523 4 19 4H10C9.44772 4 9 4.44772 9 5V7ZM5 9C4.44772 9 4 9.44772 4 10V19C4 19.5523 4.44772 20 5 20H14C14.5523 20 15 19.5523 15 19V10C15 9.44772 14.5523 9 14 9H5Z" fill="currentColor"></path>
</svg>`;
const COPIED_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path fill-rule="evenodd" clip-rule="evenodd" d="M18.0633 5.67387C18.5196 5.98499 18.6374 6.60712 18.3262 7.06343L10.8262 18.0634C10.6585 18.3095 10.3898 18.4679 10.0934 18.4957C9.79688 18.5235 9.50345 18.4178 9.29289 18.2072L4.79289 13.7072C4.40237 13.3167 4.40237 12.6835 4.79289 12.293C5.18342 11.9025 5.81658 11.9025 6.20711 12.293L9.85368 15.9396L16.6738 5.93676C16.9849 5.48045 17.607 5.36275 18.0633 5.67387Z" fill="currentColor"></path>
</svg>`;

function addCopyIcon(container, textToCopy) {
    const iconContainer = document.createElement('div');
    iconContainer.className = 'copy-icon-container';
    iconContainer.innerHTML = COPY_ICON;
    iconContainer.addEventListener('click', () => {
        navigator.clipboard.writeText(textToCopy).then(() => {
            iconContainer.innerHTML = COPIED_ICON;
            setTimeout(() => { iconContainer.innerHTML = COPY_ICON; }, 2000);
        });
    });
    container.appendChild(iconContainer);
}

const FOLD_PREVIEW_CHARS = 200;

function buildField(label, text, { urlList = false, foldable = false } = {}) {
    const fragment = document.createDocumentFragment();

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = label;
    fragment.appendChild(title);

    const box = document.createElement('div');
    box.className = urlList ? 'text-area-gradient url-field' : 'text-area-gradient';
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'content-wrapper';
    if (urlList) {
        for (const url of cleanAndSplitUrls(text)) {
            const line = document.createElement('div');
            line.textContent = url;
            contentWrapper.appendChild(line);
        }
    } else if (foldable && text.length > FOLD_PREVIEW_CHARS) {
        let expanded = false;
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'fold-toggle';
        const render = () => {
            contentWrapper.textContent = expanded ? text : `${text.slice(0, FOLD_PREVIEW_CHARS)}…`;
            toggle.textContent = expanded
                ? 'Show less'
                : `Show all (${text.length.toLocaleString()} characters)`;
        };
        toggle.addEventListener('click', event => {
            event.preventDefault();
            expanded = !expanded;
            render();
        });
        render();
        box.appendChild(contentWrapper);
        box.appendChild(toggle);
        addCopyIcon(box, text);
        fragment.appendChild(box);
        return fragment;
    } else {
        contentWrapper.textContent = text;
    }
    box.appendChild(contentWrapper);
    addCopyIcon(box, text);
    fragment.appendChild(box);

    return fragment;
}

function formatTime(time) {
    try {
        return new Date(time).toLocaleTimeString();
    } catch (_) {
        return "";
    }
}

function buildButton(label, onClick) {
    const button = document.createElement('button');
    button.textContent = label;
    button.addEventListener('click', event => {
        event.preventDefault();
        onClick(button);
    });
    return button;
}

function buildCard(entry, index) {
    const card = document.createElement('details');
    card.className = 'box card';
    card.open = index === 0;

    const summary = document.createElement('summary');
    const summaryTitle = document.createElement('span');
    summaryTitle.className = 'summary-title';
    summaryTitle.textContent = entry.title || entry.url || "Untitled";
    const summaryMeta = document.createElement('span');
    summaryMeta.className = 'summary-meta';
    summaryMeta.textContent = [entry.decryptionMethod, formatTime(entry.time)].filter(Boolean).join(" · ");
    summary.appendChild(summaryTitle);
    summary.appendChild(summaryMeta);
    card.appendChild(summary);

    card.appendChild(buildField('Video URL:', entry.url, { urlList: true }));
    card.appendChild(buildField('Video Title:', entry.title));
    card.appendChild(buildField('PSSH:', entry.pssh, { foldable: true }));
    card.appendChild(buildField('Manifest Url(s):', entry.streamUrl, { urlList: true }));
    if (entry.otherStreamUrl) {
        card.appendChild(buildField('Other URLs seen on this page:', entry.otherStreamUrl, { urlList: true }));
    }
    card.appendChild(buildField(`Decryption Keys (Extracted through ${entry.decryptionMethod} DRM):`, entry.keys));

    const buttons = document.createElement('div');
    buttons.className = 'button-container';
    buttons.appendChild(buildButton('Export as JSON', () => exportJson(entry)));
    buttons.appendChild(buildButton('Copy Entry', button => copyEntry(entry, button)));
    buttons.appendChild(buildButton('Get as N_M3U8DL-RE Commands', () => openNm3u8Commands(entry)));
    buttons.appendChild(buildButton('Play & Enjoy!', () => openPlayer(entry)));
    card.appendChild(buttons);

    return card;
}

function renderExtractions(entries) {
    const cards = entries.map((entry, index) => buildCard(normaliseEntry(entry), index));
    extractionsContainer.replaceChildren(...cards);
}

if (!isMainKeyTab) {
    document.title = "Decrypt Labs - KeyXtractor | Other Decryption Keys Extracted @ The Same Time";
    pageSubtitle.textContent = "Extracted while the key tab was showing a different set";
}

chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.action !== 'updatePopup') return;
    if (String(message.popupId) !== htmlPopupId) return;

    const entry = normaliseEntry(message);
    if (isMainKeyTab && Array.isArray(message.recent) && message.recent.length) {
        renderExtractions(message.recent);
    } else {
        renderExtractions([entry]);
    }

    try {
        new Audio('notification.wav').play().catch(() => {});
    } catch (_) {}

    saveToHistory(entry);
});

if (isMainKeyTab) {
    chrome.runtime.sendMessage({ action: 'getRecentExtractions' }, response => {
        if (chrome.runtime.lastError || !response || !Array.isArray(response.recent)) return;
        if (response.recent.length) renderExtractions(response.recent);
    });
}
