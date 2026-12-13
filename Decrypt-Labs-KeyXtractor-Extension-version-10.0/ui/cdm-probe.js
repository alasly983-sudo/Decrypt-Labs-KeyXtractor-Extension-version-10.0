(async () => {
    const answer = await globalThis.KeyXtractorCdmSupport.probeNativeCdm(navigator);
    chrome.runtime.sendMessage({ action: "reportNativeCdm", ...answer });
})();
