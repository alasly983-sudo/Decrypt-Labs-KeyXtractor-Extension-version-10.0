(function(root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.KeyXtractorApiKey = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    const API_KEY_PATTERN = /^\d+(_[a-f0-9]+|_temp)?_KeyXtractor_(api|ext|api_ext|ultimate|elite)$/;

    function isApiKey(value) {
        return typeof value === "string" && API_KEY_PATTERN.test(value);
    }

    return { API_KEY_PATTERN, isApiKey };
});
