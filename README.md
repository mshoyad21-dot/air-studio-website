# Air Studio — AI Assistant (Cloudflare Workers + Firebase Auth + OpenRouter)

A production-ready AI chat assistant: Google Sign-In (Firebase Auth), a
glassmorphic mobile-first UI with light/dark mode, and a Cloudflare Worker
backend that calls OpenRouter's free models with automatic fallback when a
model is rate-limited or unavailable.

## Project structure

```
air-studio/
├── wrangler.jsonc        # Cloudflare Worker config (static assets + worker)
├── package.json
├── src/
│   ├── index.js          # Worker entrypoint: routes + CORS
│   ├── auth.js           # Verifies Firebase ID tokens with Web Crypto (no SDK)
│   ├── models.js         # Model catalog + ordered fallback chain
│   └── openrouter.js     # Calls OpenRouter, auto-switches models on failure
├── public/
│   ├── index.html        # UI markup
│   ├── styles.css        # Glassmorphic light/dark theme, responsive
│   └── app.js            # Firebase Auth + chat logic (ES modules, no build step)
└── README.md
```

No npm runtime dependencies are required — the only dev dependency is
`wrangler` itself, used to develop and deploy.

## 1. Firebase setup

This project is wired to the Firebase project **air-studio-website**. If you
want to use your own project instead:

1. Open the [Firebase console](https://console.firebase.google.com/) → your
   project → **Authentication → Sign-in method** → enable **Google**.
2. Go to **Project settings → General → Your apps → Web app** and copy the
   `firebaseConfig` object.
3. Paste it into `public/app.js`, replacing the `firebaseConfig` constant
   near the top of the file.
4. Update `FIREBASE_PROJECT_ID` in `wrangler.jsonc` (`vars`) to match your
   Firebase project id — the backend uses it to verify tokens' `aud`/`iss`
   claims.
5. In **Authentication → Settings → Authorized domains**, add the domain you
   will deploy to (e.g. `air-studio.<your-subdomain>.workers.dev`, or your
   custom domain). `localhost` is already included by default for local
   development.

## 2. OpenRouter setup

1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys).
2. Never put it in any file that gets committed or deployed as a static
   asset — it is read only from a Cloudflare **Secret** on the server side.

## 3. Install & configure

```bash
npm install          # installs wrangler
npx wrangler login   # authenticate with your Cloudflare account

# Set the OpenRouter key as a secret (prompts for the value, not stored in git)
npx wrangler secret put OPENROUTER_API_KEY
```

## 4. Local development

```bash
npm run dev
```

This serves the worker and the `public/` assets together at
`http://localhost:8787`, so `/api/chat` and `/api/models` work exactly as
they will in production. Add `http://localhost:8787` and `localhost` to
Firebase's authorized domains for local Google Sign-In to work.

## 5. Deploy to Cloudflare

```bash
npm run deploy
```

Wrangler prints your live URL, e.g.
`https://air-studio.<your-subdomain>.workers.dev` — the project is currently
configured to deploy under the name `air-studio`
(`airstudio.salmaakter979445.workers.dev` for this account). Add that exact
host to Firebase's **Authorized domains** list, or sign-in will fail with an
`auth/unauthorized-domain` error.

## 6. Deploy from GitHub

1. Push this folder to a new GitHub repository.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Connect to
   Git**, pick the repository.
3. Build command: `npm install` (no build step needed otherwise). Deploy
   command / entry: wrangler picks up `wrangler.jsonc` automatically.
4. Add the `OPENROUTER_API_KEY` secret under the Worker's
   **Settings → Variables and Secrets** in the dashboard (mark it
   "Encrypted").
5. Every push to the connected branch redeploys automatically.

## How the pieces fit together

- **`src/auth.js`** verifies a Firebase ID token's RS256 signature against
  Google's public JWKS using the Web Crypto API — no `firebase-admin`
  package, so it runs in the Workers runtime with zero npm dependencies.
- **`src/openrouter.js`** tries the user's selected model first. If
  OpenRouter responds with `402/404/408/429/500/502/503/504`, it walks the
  ordered fallback chain from `src/models.js` and retries with the next
  model until one succeeds (or all fail). The API response includes
  `usedModel` and `switchedFrom` so the UI can show the
  "⚡ Auto-switched" badge.
- **`public/app.js`** signs the user in with `signInWithPopup`, attaches the
  Firebase ID token as `Authorization: Bearer <token>` on every `/api/chat`
  call, and refreshes the token every 50 minutes for long sessions.
- Chat history is kept in the browser's `localStorage` (per-device, not
  synced) — nothing conversation-related is stored on the server.
- Voice input uses the browser's built-in **Web Speech API**
  (`webkitSpeechRecognition`), which is why no `heygen`/`fish-audio` call is
  made for the "Voice Chat" quick action — those catalog entries are
  speech-*generation* models, listed for completeness but marked
  "coming soon" in the UI, since turning them into working text-to-speech
  needs a separate streaming/audio endpoint beyond this chat API.

## Model catalog

All free OpenRouter models you provided are in `src/models.js`, grouped into
`text`, `reasoning`, `decision`, `voice` (creative/TTS, not yet wired to a
chat call), `embedding` and `rerank`. Only `text` + `reasoning` + `decision`
are used for chat and fallback, since embeddings/rerank models don't return
chat completions.

## Notes & limits

- Attached files are capped at 300 KB and the first 6,000 characters are
  sent to the model, to keep prompts inside free-tier context limits.
- The last 40 messages of a conversation are sent as context per request.
- CORS is wide open (`*`) on the API for simplicity; tighten
  `Access-Control-Allow-Origin` in `src/index.js` to your exact domain
  before using this in a stricter production setting.
