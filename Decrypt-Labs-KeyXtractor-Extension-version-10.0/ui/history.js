const windowWidth = 800;
const windowHeight = 600;

function cleanAndSplitUrls(streamUrls) {
    streamUrls = streamUrls.replace(/^\n+|\n+$/g, "");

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
    const lines = input.trim().split('\n');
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
    
    const lines = input.trim().split('\n');
    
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
        return null;
    }
}

function loadHistory() {
    chrome.storage.local.get({ history: [] }, function(result) {
        let history = result.history;
        displayHistory(history);
    });
}

let searchQuery = '';

function displayHistory(history) {
    const historyContainer = document.getElementById('historyContainer');
    historyContainer.innerHTML = '';
    const terms = KeyXtractorHistorySearch.searchTerms(searchQuery);
    const searching = terms.length > 0;

    if (history.length === 0) {
        historyContainer.innerHTML = '<p>No history available.</p>';
        showSearchCount('');
        return;
    }

    const { own, imported } = KeyXtractorHistoryImport.partition(history);
    const ownShown = KeyXtractorHistorySearch.filterItems(own.map((item, position) => ({ ...item, number: own.length - position })), terms);
    const importedShown = KeyXtractorHistorySearch.filterItems(imported.map((item, position) => ({ ...item, number: imported.length - position })), terms);
    showSearchCount(searching ? `Showing ${ownShown.length + importedShown.length} of ${history.length} entries` : '');

    if (searching && !ownShown.length && !importedShown.length) {
        historyContainer.innerHTML = `<p>No entries match "${KeyXtractorHistorySearch.escapeHtml(searchQuery.trim())}".</p>`;
        return;
    }

    ownShown.forEach(item => {
        const heading = `Entry ${item.number}`;
        const note = `Created/Last Updated @ ${new Date(item.entry.timestamp).toLocaleString()}`;
        historyContainer.appendChild(entryElement(item.entry, item.index, heading, note, false, terms));
    });
    if (importedShown.length) {
        const divider = document.createElement('div');
        divider.className = 'imported-divider';
        const count = searching ? `${importedShown.length} of ${imported.length}` : `${imported.length}`;
        divider.innerHTML = `<h2>Imported from an older version (${count})</h2><p>Entries read from export files; the same content is never added twice.</p>`;
        historyContainer.appendChild(divider);
        importedShown.forEach(item => {
            const heading = `Imported entry ${item.number}`;
            const source = item.entry.imported || {};
            const when = source.at ? new Date(source.at).toLocaleString() : '';
            const note = `Imported from ${source.file || 'a file'} @ ${when}${source.exportedAt ? `, exported ${source.exportedAt}` : ''}`;
            historyContainer.appendChild(entryElement(item.entry, item.index, heading, note, true, terms));
        });
    }
}

function showSearchCount(message) {
    const element = document.getElementById('searchCount');
    if (element) element.textContent = message;
}

function applySearch(query) {
    searchQuery = String(query || '');
    loadHistory();
}

function entryElement(entry, index, heading, note, imported, terms = []) {
        const entryDiv = document.createElement('div');
        entryDiv.className = imported ? 'history-entry imported' : 'history-entry';

        const entryHeader = document.createElement('div');
        entryHeader.className = 'entry-header';
        const badge = imported ? '<span class="imported-badge">Imported</span>' : '';
        entryHeader.innerHTML = `<h2>${heading}${badge}</h2><p>${note}</p>`;

        const entryContent = document.createElement('div');
        entryContent.className = 'entry-content';

        const videoUrlDiv = createField('Video URL:', entry.url, terms);
        entryContent.appendChild(videoUrlDiv);

        const videoTitleDiv = createField('Video Title:', entry.title, terms);
        entryContent.appendChild(videoTitleDiv);

        const psshDiv = createField('PSSH:', entry.pssh, terms);
        entryContent.appendChild(psshDiv);

        const manifestUrlsDiv = createField('Manifest Url(s):', entry.streamUrl, terms);
        entryContent.appendChild(manifestUrlsDiv);

        const otherStreamUrls = String(entry.otherStreamUrl || "").trim();
        if (otherStreamUrls) {
            entryContent.appendChild(createField('Other Url(s) seen on this page:', otherStreamUrls, terms));
        }

        const decryptionKeysDiv = createField('Decryption Keys:', entry.keys, terms);
        entryContent.appendChild(decryptionKeysDiv);
		
        const drmTypeDiv = createField('Decryption Method:', entry.decryptionMethod, terms);
        entryContent.appendChild(drmTypeDiv);

        const buttonsDiv = document.createElement('div');
        buttonsDiv.className = 'entry-buttons';

        const refreshButton = document.createElement('button');
        refreshButton.textContent = 'Update Keys';
        refreshButton.addEventListener('click', function(event) {
            refreshEntry(entry, index, event);
        });
        buttonsDiv.appendChild(refreshButton);

        const copyAllButton = document.createElement('button');
        copyAllButton.textContent = 'Copy Entry';
        copyAllButton.addEventListener('click', function() {
            copyAllEntry(entry);
        });
        buttonsDiv.appendChild(copyAllButton);
		
        const downloadAsJSONButton = document.createElement('button');
        downloadAsJSONButton.textContent = 'Export Entry as JSON';
        downloadAsJSONButton.addEventListener('click', function() {
            downloadAsJSON(entry.url.trim(), entry.title.trim(), entry.pssh.trim(), entry.streamUrl, entry.keys, entry.decryptionMethod, entry.otherStreamUrl || "");
        });
        buttonsDiv.appendChild(downloadAsJSONButton);

        const getNm3u8dlreCommandsButton = document.createElement('button');
        getNm3u8dlreCommandsButton.textContent = 'Get Entry as N_M3U8DL-RE Commands';
        getNm3u8dlreCommandsButton.addEventListener('click', function() {
            getNm3u8dlreCommands(entry.url.trim(), entry.title.trim(), entry.streamUrl, entry.keys.trim().replace(/\n/g, " "), entry.otherStreamUrl || "");
        });
        buttonsDiv.appendChild(getNm3u8dlreCommandsButton);
		
        const playLinksButton = document.createElement('button');
        playLinksButton.textContent = 'Play Entry in Browser';
        playLinksButton.addEventListener('click', function() {
            playLinks(entry.url.trim(), entry.title.trim(), entry.streamUrl, entry.keys, entry.otherStreamUrl || "");
        });
        buttonsDiv.appendChild(playLinksButton);
		
        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete Entry';
        deleteButton.addEventListener('click', function() {
            deleteEntry(index);
        });
        buttonsDiv.appendChild(deleteButton);

        entryDiv.appendChild(entryHeader);
        entryDiv.appendChild(entryContent);
        entryDiv.appendChild(buttonsDiv);

        return entryDiv;
}

let importQueue = Promise.resolve();

function importHistoryText(fileText, fileName) {
    const work = importQueue.then(() => new Promise(resolve => {
        const { records, problem } = KeyXtractorHistoryImport.parseExportText(fileText);
        if (problem) {
            resolve(`${fileName}: ${problem}`);
            return;
        }
        chrome.storage.local.get({ history: [] }, function(result) {
            const outcome = KeyXtractorHistoryImport.mergeImport(result.history, records, { now: new Date().toISOString(), fileName });
            const summary = importSummaryText(fileName, outcome);
            if (!outcome.added) {
                resolve(summary);
                return;
            }
            chrome.storage.local.set({ history: outcome.history }, function() {
                loadHistory();
                resolve(summary);
            });
        });
    }));
    importQueue = work.catch(() => {});
    return work.then(summary => {
        showImportSummary(summary);
        return summary;
    });
}

function importSummaryText(fileName, outcome) {
    const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (!outcome.added) {
        if (outcome.duplicates && !outcome.unreadable) {
            return `Nothing new in ${fileName}: its ${count(outcome.duplicates, 'entry is', 'entries are')} already in the history.`;
        }
        if (outcome.duplicates) {
            return `Nothing new in ${fileName}: ${count(outcome.duplicates, 'entry is', 'entries are')} already in the history and ${outcome.unreadable} could not be read.`;
        }
        return `No entry of ${fileName} could be read.`;
    }
    let summary = `Imported ${count(outcome.added, 'entry', 'entries')} from ${fileName}`;
    if (outcome.duplicates) summary += `; ${count(outcome.duplicates, 'was', 'were')} already in the history`;
    if (outcome.unreadable) summary += `; ${outcome.unreadable} could not be read`;
    return `${summary}.`;
}

function showImportSummary(summary) {
    const element = document.getElementById('importSummary');
    if (element) element.textContent = summary;
}

async function importHistoryFiles(files) {
    for (const file of Array.from(files || [])) {
        let fileText;
        try {
            fileText = await file.text();
        } catch (error) {
            showImportSummary(`${file.name}: the file could not be read.`);
            continue;
        }
        await importHistoryText(fileText, file.name);
    }
}

function createField(labelText, contentText, terms = []) {
    const fieldDiv = document.createElement('div');
    fieldDiv.className = 'field';

    const label = document.createElement('div');
    label.className = 'field-label';
    label.textContent = labelText;

    const copyIcon = document.createElement('span');
    copyIcon.className = 'copy-icon';
	copyIcon.innerHTML = `
		<svg id="copy-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="icon-sm">
			<path fill-rule="evenodd" clip-rule="evenodd" d="M7 5C7 3.34315 8.34315 2 10 2H19C20.6569 2 22 3.34315 22 5V14C22 15.6569 20.6569 17 19 17H17V19C17 20.6569 15.6569 22 14 22H5C3.34315 22 2 20.6569 2 19V10C2 8.34315 3.34315 7 5 7H7V5ZM9 7H14C15.6569 7 17 8.34315 17 10V15H19C19.5523 15 20 14.5523 20 14V5C20 4.44772 19.5523 4 19 4H10C9.44772 4 9 4.44772 9 5V7ZM5 9C4.44772 9 4 9.44772 4 10V19C4 19.5523 4.44772 20 5 20H14C14.5523 20 15 19.5523 15 19V10C15 9.44772 14.5523 9 14 9H5Z" fill="currentColor"></path>
		</svg>
	`;
    copyIcon.title = 'Copy';
    copyIcon.style.cursor = 'pointer';
    copyIcon.addEventListener('click', function() {
        navigator.clipboard.writeText(contentText).then(function() {
			copyIcon.innerHTML = `
				<svg id="copied-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
					<path fill-rule="evenodd" clip-rule="evenodd" d="M18.0633 5.67387C18.5196 5.98499 18.6374 6.60712 18.3262 7.06343L10.8262 18.0634C10.6585 18.3095 10.3898 18.4679 10.0934 18.4957C9.79688 18.5235 9.50345 18.4178 9.29289 18.2072L4.79289 13.7072C4.40237 13.3167 4.40237 12.6835 4.79289 12.293C5.18342 11.9025 5.81658 11.9025 6.20711 12.293L9.85368 15.9396L16.6738 5.93676C16.9849 5.48045 17.607 5.36275 18.0633 5.67387Z" fill="currentColor"></path>
				</svg>
			`;
            setTimeout(() => {
				copyIcon.innerHTML = `
					<svg id="copy-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="icon-sm">
						<path fill-rule="evenodd" clip-rule="evenodd" d="M7 5C7 3.34315 8.34315 2 10 2H19C20.6569 2 22 3.34315 22 5V14C22 15.6569 20.6569 17 19 17H17V19C17 20.6569 15.6569 22 14 22H5C3.34315 22 2 20.6569 2 19V10C2 8.34315 3.34315 7 5 7H7V5ZM9 7H14C15.6569 7 17 8.34315 17 10V15H19C19.5523 15 20 14.5523 20 14V5C20 4.44772 19.5523 4 19 4H10C9.44772 4 9 4.44772 9 5V7ZM5 9C4.44772 9 4 9.44772 4 10V19C4 19.5523 4.44772 20 5 20H14C14.5523 20 15 19.5523 15 19V10C15 9.44772 14.5523 9 14 9H5Z" fill="currentColor"></path>
					</svg>
				`;
            }, 2000);
        }, function(err) {
        });
    });

    label.appendChild(copyIcon);

    const content = document.createElement('div');
    content.className = 'field-content';

    if (labelText === 'Video URL:') {
        content.classList.add('video-url');
    }

    if (labelText === 'Manifest Url(s):' || labelText === 'Other Url(s) seen on this page:') {
        content.classList.add('manifest-urls');
        const urls = contentText.trim().split('\n');
        urls.forEach(url => {
            const urlDiv = document.createElement('div');
            urlDiv.className = 'url-line';
            if (terms.length) {
                urlDiv.innerHTML = KeyXtractorHistorySearch.highlightHtml(url, terms);
            } else {
                urlDiv.textContent = url;
            }
            content.appendChild(urlDiv);
        });
    } else if (terms.length) {
        content.innerHTML = KeyXtractorHistorySearch.highlightHtml(contentText, terms);
    } else {
        content.textContent = contentText;
    }

    fieldDiv.appendChild(label);
    fieldDiv.appendChild(content);

    return fieldDiv;
}

function refreshEntry(entry, index, event) {
    const refreshButton = event.target;
    refreshButton.disabled = true;
    refreshButton.textContent = 'Updating...';

    const spinner = document.createElement('span');
    spinner.className = 'loading-spinner';
    spinner.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 50 50">
            <circle class="path" cx="25" cy="25" r="20" fill="none" stroke-width="5"></circle>
        </svg>
    `;
    refreshButton.appendChild(spinner);

    const apiUrl = 'https://example.com/api/refreshEntry';

    fetch(apiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(entry)
    })
    .then(response => response.json())
    .then(updatedEntry => {
        updatedEntry.timestamp = new Date().toISOString();

        chrome.storage.local.get({ history: [] }, function(result) {
            let history = result.history;
            history[index] = updatedEntry;
            chrome.storage.local.set({ history: history }, function() {
                loadHistory();
            });
        });
    })
    .catch(error => {
        alert('Failed to update entry. Please try again later.');
    })
    .finally(() => {
        spinner.remove();
        refreshButton.disabled = false;
        refreshButton.textContent = 'Update Keys';
    });
}

function copyAllEntry(entry) {
    const otherStreamUrls = String(entry.otherStreamUrl || "").trim();
    const others = otherStreamUrls ? `\nOther Url(s) seen on this page: ${otherStreamUrls}` : "";
    const content = `Video URL: ${entry.url}\nVideo Title: ${entry.title}\nPSSH: ${entry.pssh}\nManifest Url(s): ${entry.streamUrl}${others}\nDecryption Keys: ${entry.keys}\nDecryption Method: ${entry.decryptionMethod}`;
    navigator.clipboard.writeText(content).then(function() {
        alert('Entry copied to clipboard.');
    }, function(err) {
    });
}

function allStreamUrls(streamUrlsValue, otherStreamUrlsValue) {
    const urls = [...cleanAndSplitUrls(streamUrlsValue || ""), ...cleanAndSplitUrls(otherStreamUrlsValue || "")].filter(Boolean);
    return [...new Set(urls)];
}

function downloadAsJSON(videoUrl, videoTitle, pssh, streamUrlsValue, decryptionKeysValue, decryptionMethod, otherStreamUrlsValue = "") {

	let output = KeyXtractorMV3.exportRecord({ url: videoUrl, title: videoTitle, pssh, streamUrl: streamUrlsValue, otherStreamUrl: otherStreamUrlsValue, keys: decryptionKeysValue, decryptionMethod });

    let finalOutput = JSON.stringify(output, null, 2);

	let downloadComponent = document.createElement('a');
	downloadComponent.href = "data:application/octet-stream,"+encodeURIComponent(finalOutput);
	downloadComponent.download = `${videoTitle}_keys.json`;
	downloadComponent.click();
}

function getNm3u8dlreCommands(videoUrl, videoTitle, streamUrlsValue, decryptionKeysValue, otherStreamUrlsValue = "") {

    let streamUrls = allStreamUrls(streamUrlsValue, otherStreamUrlsValue);
	let headers = extractHeaders(videoUrl);
    
    let n_m3u8dl_re_vod_commands = [];
    let n_m3u8dl_re_live_commands = [];

    for (let url of streamUrls) {
        n_m3u8dl_re_vod_commands.push(`N_m3u8DL-RE "${url}" ${decryptionKeysValue} --header "Origin: ${headers.origin}" --header "Referer: ${headers.referer}" --header="User-Agent: ${navigator.userAgent}" --append-url-params --check-segments-count="false" -mt -M format=mkv --thread-count 64 --save-name "${videoTitle}"`);

        n_m3u8dl_re_live_commands.push(`N_m3u8DL-RE "${url}" ${decryptionKeysValue} --header "Origin: ${headers.origin}" --header "Referer: ${headers.referer}" --header="User-Agent: ${navigator.userAgent}" --auto-select --append-url-params --check-segments-count="false" --live-keep-segments="false" --live-pipe-mux --del-after-done --binary-merge --live-real-time-merge --mp4-real-time-decryption -mt -M format=mp4 --thread-count 64 --download-retry-count 100 --save-name "${videoTitle}"`);
	
	}
	
	let nm3u8dlreWindow = window.open("nm3u8dlrecommands.html", "_blank", `width=${windowWidth},height=${windowHeight}`);

	nm3u8dlreWindow.onload = function () {
		chrome.runtime.sendMessage({
			action: 'update_nm3u8dlre_commands',
			vodCommands: n_m3u8dl_re_vod_commands,
			liveCommands: n_m3u8dl_re_live_commands
		});
	};
}

function playLinks(videoUrl, videoTitle, streamUrlsValue, decryptionKeysValue, otherStreamUrlsValue = "") {

    let streamUrls = allStreamUrls(streamUrlsValue, otherStreamUrlsValue);
	let headers = extractHeaders(videoUrl);
	let decryptionKeys = parseAsClearKeys(decryptionKeysValue);
	decryptionKeys = { clearKeys: decryptionKeys.clearKeyConfig };

	let playLinksPopupId = Date.now();
	let playLinksWindow = window.open(`player.html?popupId=${playLinksPopupId}`, "_blank");

	playLinksWindow.onload = function () {
		chrome.runtime.sendMessage({
			action: 'set_player_values',
			videoTitle: videoTitle,
			streamUrls: streamUrls,
			clearKeyConfig: decryptionKeys,
			headers: headers,
			popupId: playLinksPopupId
		});
	};
}

function deleteEntry(index) {
    if (confirm('Are you sure you want to delete this entry?')) {
        chrome.storage.local.get({ history: [] }, function(result) {
            let history = result.history;
            history.splice(index, 1);
            chrome.storage.local.set({ history: history }, function() {
                loadHistory();
            });
        });
    }
}

function exportAllAsJSON() {
    chrome.storage.local.get({ history: [] }, function(result) {
        let history = result.history;

        if (history.length === 0) {
            alert('No history available to export.');
            return;
        }
		
		let reversedHistory = history.slice().reverse();

        let exportData = reversedHistory.map((entry, index) => {
            return {
                id: index + 1,
                lastUpdated: new Date(entry.timestamp).toLocaleString(),
                ...KeyXtractorMV3.exportRecord(entry),
            };
        });

        let finalOutput = JSON.stringify(exportData, null, 2);

		let filename = `Decrypt_Labs_Keys_History_${new Date().toISOString().slice(0,10)}.json`;
        let blob = new Blob([finalOutput], { type: 'application/json' });
        let url = URL.createObjectURL(blob);
        let downloadComponent = document.createElement('a');
        downloadComponent.href = url;
        downloadComponent.download = filename;
        downloadComponent.click();
        URL.revokeObjectURL(url);
    });
}

function clearHistory() {
    if (confirm('Are you sure you want to clear the entire history? This action cannot be undone.')) {
        chrome.storage.local.set({ history: [] }, function() {
            loadHistory();
            alert('History has been cleared.');
        });
    }
}

document.addEventListener('DOMContentLoaded', function() {
    loadHistory();
	
    const exportAllButton = document.getElementById('exportAllButton');
    exportAllButton.addEventListener('click', exportAllAsJSON);

    const clearHistoryButton = document.getElementById('clearHistoryButton');
    clearHistoryButton.addEventListener('click', clearHistory);

    const importHistoryButton = document.getElementById('importHistoryButton');
    const importHistoryFile = document.getElementById('importHistoryFile');
    importHistoryButton.addEventListener('click', function() {
        importHistoryFile.click();
    });
    importHistoryFile.addEventListener('change', async function() {
        await importHistoryFiles(importHistoryFile.files);
        importHistoryFile.value = '';
    });

    const historySearch = document.getElementById('historySearch');
    const clearSearchButton = document.getElementById('clearSearchButton');
    let searchTimer = null;
    historySearch.addEventListener('input', function() {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => applySearch(historySearch.value), 120);
    });
    historySearch.addEventListener('keydown', function(event) {
        if (event.key === 'Escape') {
            historySearch.value = '';
            applySearch('');
        }
    });
    clearSearchButton.addEventListener('click', function() {
        historySearch.value = '';
        applySearch('');
        if (historySearch.focus) historySearch.focus();
    });
});