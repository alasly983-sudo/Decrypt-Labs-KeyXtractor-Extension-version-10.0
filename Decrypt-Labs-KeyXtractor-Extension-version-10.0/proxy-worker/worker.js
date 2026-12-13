/**
 * Decrypt Labs KeyXtractor Proxy (Cloudflare Worker)
 *
 * What it does:
 * - Hides the real Decrypt Labs API key on the server (env.REAL_API_KEY).
 * - Lets you create your own users (env.USERS_JSON).
 * - Issues short-lived access tokens that LOOK like KeyXtractor API keys so the
 *   original extension accepts them.
 * - Proxies /get-request, /decrypt-response, /get-cached-keys to the real API.
 *
 * Setup (Cloudflare Dashboard, free):
 * 1. Create a Worker and paste this code.
 * 2. Add variables/secrets:
 *    - REAL_API_KEY = your real Decrypt Labs key (Secret)
 *    - USERS_JSON   = {"user1":"pass1","user2":"pass2"} (Secret or Text)
 *    - TOKEN_SECRET = any long random string (Secret)
 * 3. Deploy. Your worker URL will be like https://xxx.yourname.workers.dev
 *
 * Client flow:
 * - POST /auth  { "username": "...", "password": "..." }  -> { "token": "..." }
 * - Use that token as decrypt-labs-api-key for proxied endpoints.
 */

const UPSTREAM = "https://keyxtractor.decryptlabs.com";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, decrypt-labs-api-key, Authorization",
  "Access-Control-Max-Age": "86400",
};

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extraHeaders },
  });
}

function text(data, status = 200, extraHeaders = {}) {
  return new Response(data, { status, headers: { ...CORS, ...extraHeaders } });
}

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function getUsers(env) {
  try {
    const raw = env.USERS_JSON || "{}";
    const obj = JSON.parse(raw);
    return (obj && typeof obj === "object") ? obj : {};
  } catch {
    return {};
  }
}

function makeTokenPayload(username, ttlSeconds) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const nonce = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  // payload is URL-safe base64-ish (hex) to keep token simple
  return `${exp}.${nonce}.${toHex(username)}`;
}

function toHex(str) {
  return Array.from(new TextEncoder().encode(str)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex) {
  const bytes = new Uint8Array(hex.match(/.{1,2}/g).map(b => parseInt(b, 16)));
  return new TextDecoder().decode(bytes);
}

async function issueToken(env, username) {
  const ttl = Number(env.TOKEN_TTL_SECONDS || 60 * 60 * 24 * 30); // default 30 days
  const payload = makeTokenPayload(username, ttl);
  const secret = env.TOKEN_SECRET || "CHANGE_ME";
  const sig = (await hmacHex(secret, payload)).slice(0, 32); // keep it compact
  // Must match extension pattern: ^\d+(_[a-f0-9]+|_temp)?_KeyXtractor_(api|ext|api_ext|ultimate|elite)$
  // We encode payload in the middle hex segment.
  const middle = toHex(payload + "." + sig);
  return `999999_${middle}_KeyXtractor_api`;
}

async function verifyToken(env, token) {
  if (typeof token !== "string") return { ok: false, reason: "missing token" };
  const m = token.match(/^\d+_([a-f0-9]+)(?:_temp)?_KeyXtractor_(?:api|ext|api_ext|ultimate|elite)$/);
  if (!m) return { ok: false, reason: "invalid token format" };
  let decoded;
  try {
    decoded = fromHex(m[1]);
  } catch {
    return { ok: false, reason: "invalid token encoding" };
  }
  const parts = decoded.split(".");
  // payload: exp.nonce.usernameHex.sig
  if (parts.length !== 4) return { ok: false, reason: "invalid token payload" };
  const [expStr, nonce, usernameHex, sig] = parts;
  const exp = Number(expStr);
  if (!exp || !nonce || !usernameHex || !sig) return { ok: false, reason: "invalid token payload" };
  if (Math.floor(Date.now() / 1000) > exp) return { ok: false, reason: "token expired" };

  const payload = `${expStr}.${nonce}.${usernameHex}`;
  const secret = env.TOKEN_SECRET || "CHANGE_ME";
  const expected = (await hmacHex(secret, payload)).slice(0, 32);
  if (sig !== expected) return { ok: false, reason: "invalid token signature" };

  let username;
  try { username = fromHex(usernameHex); } catch { return { ok: false, reason: "invalid token user" }; }

  // Optional: ensure user still exists
  const users = getUsers(env);
  if (!users[username]) return { ok: false, reason: "user not allowed" };

  return { ok: true, username, exp };
}

async function handleAuth(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ message: "failed", Error: "Invalid JSON body" }, 400); }
  const username = String((body && body.username) || "").trim();
  const password = String((body && body.password) || "");
  if (!username || !password) return json({ message: "failed", Error: "username and password are required" }, 400);

  const users = getUsers(env);
  const expected = users[username];
  if (!expected || String(expected) !== password) {
    return json({ message: "failed", Error: "Invalid username or password" }, 401);
  }

  const token = await issueToken(env, username);
  return json({ message: "success", token, username, note: "Use this token as decrypt-labs-api-key / API key in the extension." });
}

async function proxyToUpstream(request, env, path) {
  const realKey = env.REAL_API_KEY;
  if (!realKey) return json({ message: "failed", Error: "Server misconfigured: REAL_API_KEY is missing" }, 500);

  const token = request.headers.get("decrypt-labs-api-key") || "";
  const v = await verifyToken(env, token);
  if (!v.ok) {
    return json({ message: "failed", Error: `Unauthorized: ${v.reason}` }, 401);
  }

  const bodyText = await request.text().catch(() => "");
  const upstreamResp = await fetch(`${UPSTREAM}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": request.headers.get("Content-Type") || "application/json",
      "Accept": request.headers.get("Accept") || "application/json",
      "decrypt-labs-api-key": realKey,
      "User-Agent": "keyxtractor-proxy-worker/1.0",
    },
    body: bodyText,
  });

  const respText = await upstreamResp.text();
  return new Response(respText, {
    status: upstreamResp.status,
    headers: {
      "Content-Type": upstreamResp.headers.get("Content-Type") || "application/json; charset=utf-8",
      ...CORS,
    },
  });
}

async function proxyPassthrough(request, env, url) {
  // Forward any other extension/backend requests to upstream as-is,
  // but NEVER leak the real key. If the client sent a proxy token, remove it.
  const headers = new Headers(request.headers);
  headers.delete("decrypt-labs-api-key");
  headers.delete("host");
  // Also avoid leaking our origin-specific headers
  const init = {
    method: request.method,
    headers,
    redirect: "follow",
  };
  if (!["GET", "HEAD"].includes(request.method)) {
    init.body = await request.text().catch(() => "");
  }
  const upstreamResp = await fetch(`${UPSTREAM}${url.pathname}${url.search}`, init);
  const respHeaders = new Headers(upstreamResp.headers);
  for (const [k, v] of Object.entries(CORS)) respHeaders.set(k, v);
  return new Response(upstreamResp.body, { status: upstreamResp.status, headers: respHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname === "/" || url.pathname === "/health") {
      return json({ ok: true, service: "keyxtractor-proxy", endpoints: ["/auth", "/get-request", "/decrypt-response", "/get-cached-keys"] });
    }

    if (url.pathname === "/auth" && request.method === "POST") {
      return handleAuth(request, env);
    }

    // Main API endpoints: validate user token, swap to real key.
    if (["/get-request", "/decrypt-response", "/get-cached-keys"].includes(url.pathname) && request.method === "POST") {
      return proxyToUpstream(request, env, url.pathname);
    }

    // Any other request that was redirected from keyxtractor.decryptlabs.com:
    // pass it through so extension features that call other backend endpoints don't break.
    if (url.pathname !== "/auth") {
      return proxyPassthrough(request, env, url);
    }

    return json({ message: "failed", Error: "Not found" }, 404);
  },
};
