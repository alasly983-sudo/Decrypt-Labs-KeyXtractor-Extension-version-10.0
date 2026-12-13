(async () => {
    const cdmSupport = globalThis.KeyXtractorCdmSupport;
    const ROBUSTNESS = ["", "150", "2000", "3000"];
    const CODECS = [
        { label: "avc1 + mp4a", video: 'video/mp4; codecs="avc1.640028"', audio: 'audio/mp4; codecs="mp4a.40.2"' },
        { label: "hev1", video: 'video/mp4; codecs="hev1.1.6.L120.B0"' },
        { label: "av01", video: 'video/mp4; codecs="av01.0.08M.08"' },
        { label: "vp09", video: 'video/mp4; codecs="vp09.00.40.08"' },
    ];
    const names = [...new Set(cdmSupport.PLAYREADY_VARIANTS.map(entry => entry.keySystem))];

    const browser = document.getElementById("browser");
    const status = document.getElementById("status");
    const table = document.getElementById("matrix");
    const probeOut = document.getElementById("probe");
    const copyButton = document.getElementById("copy");

    let brands = null;
    try {
        brands = navigator.userAgentData ? navigator.userAgentData.brands : null;
    } catch (_) {}
    browser.textContent = `${navigator.userAgent}${brands ? `  |  brands: ${brands.map(item => `${item.brand} ${item.version}`).join(", ")}` : ""}`;

    function configurationFor(codec, robustness) {
        const configuration = {
            initDataTypes: ["cenc"],
            videoCapabilities: [{ contentType: codec.video, robustness }],
        };
        if (codec.audio) configuration.audioCapabilities = [{ contentType: codec.audio, robustness }];
        return [configuration];
    }

    async function answers(keySystem, configurations) {
        try {
            await navigator.requestMediaKeySystemAccess(keySystem, configurations);
            return true;
        } catch (_) {
            return false;
        }
    }

    const header = table.insertRow();
    for (const text of ["key system", "robustness", ...CODECS.map(codec => codec.label)]) {
        const cell = document.createElement("th");
        cell.textContent = text;
        header.appendChild(cell);
    }
    const cells = new Map();
    for (const keySystem of names) {
        for (const robustness of ROBUSTNESS) {
            const row = table.insertRow();
            row.insertCell().textContent = keySystem;
            row.insertCell().textContent = robustness === "" ? '""' : robustness;
            for (const codec of CODECS) {
                const cell = row.insertCell();
                cell.textContent = "…";
                cell.className = "pending";
                cells.set(`${keySystem}|${robustness}|${codec.label}`, cell);
            }
        }
    }

    const matrix = [];
    let done = 0;
    const total = names.length * ROBUSTNESS.length * CODECS.length;
    for (const keySystem of names) {
        for (const robustness of ROBUSTNESS) {
            for (const codec of CODECS) {
                const supported = await answers(keySystem, configurationFor(codec, robustness));
                const cell = cells.get(`${keySystem}|${robustness}|${codec.label}`);
                cell.textContent = supported ? "yes" : "no";
                cell.className = supported ? "yes" : "no";
                matrix.push({ keySystem, robustness, codec: codec.label, supported });
                done += 1;
                status.textContent = `Asked ${done} of ${total}…`;
            }
        }
    }

    const probe = await cdmSupport.probeNativeCdm(navigator);
    probeOut.textContent = JSON.stringify(probe, null, 2);
    status.textContent = "Done. Copy the report and paste it back.";

    const report = { userAgent: navigator.userAgent, brands, matrix, probe };
    copyButton.disabled = false;
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
            copyButton.textContent = "Copied";
        } catch (error) {
            copyButton.textContent = `Could not copy: ${error.message}`;
        }
    });
})();
