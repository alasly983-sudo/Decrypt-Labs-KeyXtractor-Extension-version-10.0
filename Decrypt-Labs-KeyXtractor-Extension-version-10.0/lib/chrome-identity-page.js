(function() {
    const identities = globalThis.KeyXtractorBrowserIdentity;
    let installed = false;
    try {
        const identity = identities && identities.chromeWindows;
        installed = !!identity &&
            typeof identity.installNavigatorIdentity === "function" &&
            identity.installNavigatorIdentity(globalThis);
        if (installed && typeof identity.installGpuIdentity === "function") {
            identity.installGpuIdentity(globalThis);
        }
    } finally {
        delete globalThis.KeyXtractorBrowserIdentity;
    }
    if (!installed) {
        throw new Error("Unable to install the Windows Chrome identity.");
    }
    return true;
})();
