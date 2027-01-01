# Nocturne Google OAuth Worker

This Worker owns the Google OAuth authorization-code flow. It stores only the
Google refresh token in a private Cloudflare KV namespace and returns short-lived
access tokens to the public web app. The browser never receives the Google client
secret or refresh token.

## Required Cloudflare secrets

```powershell
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

The Google OAuth client must be a **Web application** client. Add the Worker
callback URL as an authorized redirect URI and keep the public app origin in
`ALLOWED_ORIGINS`.

