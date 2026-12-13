# KeyXtractor Secure Proxy (Free)

This folder contains a Cloudflare Worker that hides your real Decrypt Labs API key.

## What it does
- Stores your real `REAL_API_KEY` on the server (Cloudflare secret).
- Lets you create usernames/passwords (`USERS_JSON`).
- Gives each user a token (looks like a KeyXtractor key) after `/auth` login.
- Proxies `/get-request`, `/decrypt-response`, `/get-cached-keys` to `https://keyxtractor.decryptlabs.com` using your real key.

The extension was modified to:
- Ask for local login (UI lock).
- Login to your proxy and save only the token.
- Redirect requests from `keyxtractor.decryptlabs.com` to your proxy via a dynamic DNR rule.

## Free setup (Cloudflare Workers)
1. Create a free Cloudflare account.
2. Go to **Workers & Pages** > **Create** > **Worker**.
3. Replace the default code with the contents of `worker.js`.
4. Open **Settings** > **Variables and Secrets** and add:
   - `REAL_API_KEY` (Secret) = your real Decrypt Labs API key
   - `USERS_JSON` (Secret) = `{"user1":"pass1","user2":"pass2"}`
   - `TOKEN_SECRET` (Secret) = a long random string
   - (optional) `TOKEN_TTL_SECONDS` = `2592000` (30 days)
5. Click **Deploy**.
6. Copy your Worker URL, e.g. `https://keyxtractor-proxy.yourname.workers.dev`.

## How to use with the modified extension
1. Load the extension folder in `chrome://extensions` (Developer mode > Load unpacked).
2. Open the extension popup.
3. In setup:
   - Proxy URL: your Worker URL
   - Username/password: one of the users you put in `USERS_JSON`
4. Click **Login & Save**.
5. The extension stores only the token (not your real API key).

## Manage users
- Add/remove users by editing `USERS_JSON` in Cloudflare Worker settings.
- To revoke everyone immediately, change `TOKEN_SECRET`.

## Notes
- Keep `REAL_API_KEY` as a Cloudflare Secret (never put it in extension files).
- This protects the real API key from extension users. Users still get a working token until you revoke it.
- For local personal use only (no sharing), you can leave Proxy URL empty and save the key directly (local deterrent mode).