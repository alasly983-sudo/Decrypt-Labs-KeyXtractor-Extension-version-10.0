(function(root, factory) {
    const exported = factory();

    if (typeof module === "object" && module.exports) {
        module.exports = exported;
    }

    if (root && root.document) {
        Object.defineProperty(root, "KeyXtractorEmeMessageUtils", {
            value: Object.freeze(exported),
            configurable: true,
            enumerable: false,
            writable: false,
        });
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
    "use strict";

    function copyBufferSource(value) {
        if (value instanceof ArrayBuffer) return value.slice(0);
        if (ArrayBuffer.isView(value)) {
            return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
        }
        throw new TypeError("Expected an ArrayBuffer or ArrayBuffer view");
    }

    function parseJsonMessage(value) {
        try {
            const text = new TextDecoder("utf-8", { fatal: true })
                .decode(copyBufferSource(value))
                .trim();
            if (!text || (text[0] !== "{" && text[0] !== "[")) return null;
            const parsed = JSON.parse(text);
            if (!parsed || typeof parsed !== "object") return null;
            if (!Array.isArray(parsed.kids) && !Array.isArray(parsed.keys)) return null;
            return parsed;
        } catch (_) {
            return null;
        }
    }

    function decodePlayReadyXml(value) {
        try {
            const bytes = new Uint8Array(copyBufferSource(value));
            if (bytes.byteLength < 4) return null;

            let encoding = "utf-8";
            let offset = 0;
            if (bytes[0] === 0xff && bytes[1] === 0xfe) {
                encoding = "utf-16le";
                offset = 2;
            } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
                encoding = "utf-16be";
                offset = 2;
            } else if (bytes[1] === 0 && bytes[3] === 0) {
                encoding = "utf-16le";
            } else if (bytes[0] === 0 && bytes[2] === 0) {
                encoding = "utf-16be";
            }

            const text = new TextDecoder(encoding, { fatal: false })
                .decode(bytes.subarray(offset))
                .replace(/^\uFEFF/, "")
                .trim();
            if (!text.startsWith("<")) return null;
            if (!/(?:<\?xml|<[^>]*PlayReady|<[^>]*Challenge|<[^>]*WRMHEADER|<[^>]*Envelope)/i.test(text)) {
                return null;
            }
            return text;
        } catch (_) {
            return null;
        }
    }

    function readWidevineEnvelope(value) {
        try {
            const bytes = new Uint8Array(copyBufferSource(value));
            if (bytes.byteLength < 2) return null;
            let pos = 0;
            const readVarint = () => {
                let result = 0;
                let shift = 0;
                while (pos < bytes.length) {
                    const byte = bytes[pos++];
                    result += (byte & 0x7f) * Math.pow(2, shift);
                    if ((byte & 0x80) === 0) return result;
                    shift += 7;
                    if (shift > 42) throw new Error("varint too long");
                }
                throw new Error("varint truncated");
            };
            const envelope = { type: 0, msg: null, signature: null, sessionKey: null };
            let sawField = false;
            while (pos < bytes.length) {
                const tag = readVarint();
                if (tag > 0xffffffff) return null;
                const fieldNumber = tag >>> 3;
                const wireType = tag & 0x07;
                if (fieldNumber === 0) return null;
                if (fieldNumber === 1 && wireType === 0) {
                    envelope.type = readVarint();
                    sawField = true;
                } else if (fieldNumber === 2 && wireType === 2) {
                    const length = readVarint();
                    if (pos + length > bytes.length) return null;
                    envelope.msg = bytes.slice(pos, pos + length);
                    pos += length;
                    sawField = true;
                } else if (fieldNumber === 3 && wireType === 2) {
                    const length = readVarint();
                    if (pos + length > bytes.length) return null;
                    envelope.signature = bytes.slice(pos, pos + length);
                    pos += length;
                    sawField = true;
                } else if (fieldNumber === 4 && wireType === 2) {
                    const length = readVarint();
                    if (pos + length > bytes.length) return null;
                    envelope.sessionKey = bytes.slice(pos, pos + length);
                    pos += length;
                    sawField = true;
                } else if (wireType === 0) {
                    readVarint();
                } else if (wireType === 2) {
                    const length = readVarint();
                    if (pos + length > bytes.length) return null;
                    pos += length;
                } else if (wireType === 5) {
                    pos += 4;
                } else if (wireType === 1) {
                    pos += 8;
                } else {
                    return null;
                }
            }
            if (!sawField || pos !== bytes.length) return null;
            return envelope;
        } catch (_) {
            return null;
        }
    }

    return {
        copyBufferSource,
        parseJsonMessage,
        decodePlayReadyXml,
        readWidevineEnvelope,
    };
});
