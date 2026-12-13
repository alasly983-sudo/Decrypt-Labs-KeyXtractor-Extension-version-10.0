document.addEventListener('DOMContentLoaded', function () {
    const proxyUrlEl = document.getElementById('proxy-url');
    const usernameEl = document.getElementById('username');
    const passwordEl = document.getElementById('password');
    const loginButton = document.getElementById('login-button');
    const statusLine = document.getElementById('status-line');
    const statusMessage = document.getElementById('status-message');
    const clearKeyForwardingToggle = document.getElementById('clearkey-forwarding-toggle');
    const historyButton = document.getElementById('history-button');
    const closeButton = document.getElementById('close-button');

    const PROXY_RULE_ID = 91001;

    function showStatus(message, isError) {
        statusMessage.textContent = message || '';
        statusMessage.classList.toggle('error', !!isError);
    }

    function setStatusLine(text) {
        statusLine.textContent = text;
    }

    function getStorage(keys) {
        return new Promise(resolve => chrome.storage.local.get(keys, resolve));
    }
    function setStorage(obj) {
        return new Promise(resolve => chrome.storage.local.set(obj, resolve));
    }

    function normalizeProxyUrl(url) {
        const v = String(url || '').trim().replace(/\/+$/, '');
        if (!v) return '';
        const u = new URL(v);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Proxy URL must be http/https');
        return u.origin;
    }

    async function applyProxyRedirect(proxyUrl) {
        const removeRuleIds = [PROXY_RULE_ID];
        if (!proxyUrl) {
            await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: [] });
            return;
        }
        const base = normalizeProxyUrl(proxyUrl);
        const rule = {
            id: PROXY_RULE_ID,
            priority: 1,
            action: { type: 'redirect', redirect: { regexSubstitution: base + '/\\1' } },
            condition: {
                regexFilter: '^https://keyxtractor\\.decryptlabs\\.com/(.*)',
                resourceTypes: ['xmlhttprequest', 'other']
            }
        };
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: [rule] });
    }

    async function proxyLogin(proxyUrl, username, password) {
        const base = normalizeProxyUrl(proxyUrl);
        const resp = await fetch(base + '/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.message !== 'success' || !data.token) {
            throw new Error(data.Error || data.error || ('Login failed (HTTP ' + resp.status + ')'));
        }
        return { token: data.token, proxyUrl: base };
    }

    function maskToken(token) {
        if (!token) return '';
        const t = String(token);
        if (t.length <= 12) return 'configured';
        return t.slice(0, 6) + '...' + t.slice(-4);
    }

    async function boot() {
        const data = await getStorage(['apiKey', 'proxyUrl', 'clearKeyForwardingEnabled', 'savedUsername']);
        proxyUrlEl.value = data.proxyUrl || 'https://aged-shape-a212.codeup39.workers.dev';
        if (data.savedUsername) usernameEl.value = data.savedUsername;
        clearKeyForwardingToggle.checked = data.clearKeyForwardingEnabled !== false;

        if (data.proxyUrl && data.apiKey) {
            setStatusLine('Connected via proxy (' + maskToken(data.apiKey) + ')');
            try { await applyProxyRedirect(data.proxyUrl); } catch (e) { console.warn(e); }
        } else if (data.apiKey) {
            setStatusLine('Configured (direct mode)');
        } else {
            setStatusLine('Not configured');
        }
    }

    loginButton.addEventListener('click', async function () {
        const proxyUrl = (proxyUrlEl.value || '').trim();
        const username = (usernameEl.value || '').trim();
        const password = passwordEl.value || '';
        if (!proxyUrl || !username || !password) {
            showStatus('Enter proxy URL, username, and password.', true);
            return;
        }
        try {
            showStatus('Logging in...', false);
            loginButton.disabled = true;
            const r = await proxyLogin(proxyUrl, username, password);
            await setStorage({ apiKey: r.token, proxyUrl: r.proxyUrl, savedUsername: username });
            await applyProxyRedirect(r.proxyUrl);
            setStatusLine('Connected via proxy (' + maskToken(r.token) + ')');
            passwordEl.value = '';
            showStatus('Saved. Proxy is active.', false);
        } catch (err) {
            console.error(err);
            showStatus(err && err.message ? err.message : 'Login failed.', true);
        } finally {
            loginButton.disabled = false;
        }
    });

    clearKeyForwardingToggle.addEventListener('change', async function () {
        await setStorage({ clearKeyForwardingEnabled: clearKeyForwardingToggle.checked });
        showStatus(clearKeyForwardingToggle.checked ? 'Video Playback enabled.' : 'Video Playback disabled.', false);
    });

    historyButton.addEventListener('click', function () {
        window.open('history.html', '_blank', 'width=800,height=600,resizable=yes');
    });

    closeButton.addEventListener('click', function () { window.close(); });

    boot().catch(function (err) {
        console.error(err);
        showStatus('Error loading settings.', true);
    });
});
