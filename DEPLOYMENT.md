# PrepBuddy: credentials and deployment guide

This guide sets up **every credential from scratch** and deploys:

- **API** (`server/`) → [Render](https://render.com) (free tier works; any Node 24 host or Docker also works)
- **Web app** (`client/`) → [Vercel](https://vercel.com)

Do the steps in order. Keep a scratch note open (a password manager secure note is best) to collect values as you go. **Never paste them into the repo, an issue, or chat.**

| # | Service | What you get | Goes into |
|---|---------|--------------|-----------|
| 1 | MongoDB Atlas | `MONGO_URL` | server |
| 2 | Firebase | 7 web-config values + service account key | client + server |
| 3 | GitHub OAuth app | Client ID + secret (for "Sign in with GitHub") | Firebase console only |
| 4 | Google AI Studio | `GEMINI_API_KEY` | server |
| 5 | Cloudinary | cloud name, API key, API secret | server |
| 6 | Gmail | App password for the contact form | server |
| 11 | Sentry (optional) | Two DSNs (server + browser) | server + client |
| 12 | Vercel Analytics (optional) | Nothing: one toggle | Vercel dashboard |

---

## 0. First, shut the old credentials off

You lost the old `.env`, but the old values still exist inside each provider and may still be live, possibly in an old deployment's settings. **Treat them as leaked**: each step below says where to delete or revoke the old one *after* you create the new one.

> Tip: if your old Render/Vercel projects still exist, their **Environment** settings pages may still show the old values. Don't reuse them anyway. Rotating is the point.

---

## 1. MongoDB Atlas → `MONGO_URL`

1. Sign in at <https://cloud.mongodb.com>. If you still have the old cluster, use it (your data is kept). Otherwise **Create** a free **M0** cluster.
2. **Security → Database Access → Add New Database User**
   - Authentication: Password → **Autogenerate Secure Password** → copy it.
   - Username: e.g. `prepbuddy-app`
   - Privileges: **Read and write to any database** (or a specific-privilege role `readWrite` on database `prepbuddy`).
3. **Delete the old database user(s)** on the same page (the one your old `.env` used).
4. **Security → Network Access → Add IP Address**
   - Render's free tier has no fixed outbound IP, so use `0.0.0.0/0` (allow from anywhere). The strong password is what protects you. On a paid host with static IPs, list only those IPs instead.
5. **Database → Connect → Drivers** → copy the connection string and complete it:

   ```
   mongodb+srv://prepbuddy-app:<PASSWORD>@<cluster>.xxxxx.mongodb.net/prepbuddy?retryWrites=true&w=majority
   ```

   - Replace `<PASSWORD>`. If it contains `@ : / ? # [ ]` or `%`, URL-encode it (or regenerate one without them).
   - Note the **`/prepbuddy`** database name before the `?`.

**Reusing the old cluster with existing data?** v2 changed how IDs are stored. After step 7, run this once:

```powershell
cd server; npm run migrate:ids
```

It is safe to run more than once, and not needed on a fresh database.

---

## 2. Firebase → web config + service account

Open <https://console.firebase.google.com> and pick your project (or create one).

### 2a. Web app config (public values → client)

**Project settings (gear icon) → General → Your apps.** If there is no Web app, click **`</>`** to add one. Under **SDK setup and configuration → Config**, copy:

| Firebase key | Client env variable |
|---|---|
| `apiKey` | `VITE_FIREBASE_API_KEY` |
| `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `VITE_FIREBASE_PROJECT_ID` |
| `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` |
| `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
| `appId` | `VITE_FIREBASE_APP_ID` |
| `measurementId` | `VITE_FIREBASE_MEASUREMENT_ID` (only if Analytics is on) |

These are **not secrets** (they ship to every browser). Security comes from the authorized-domains list (2d) and the server verifying tokens.

### 2b. Service account key (SECRET → server)

1. **Project settings → Service accounts → Firebase Admin SDK → Generate new private key → Generate key.** A `.json` file downloads.
2. Convert it to one base64 line (PowerShell; change the path):

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\your-project-firebase-adminsdk-xxxxx.json")) | Set-Clipboard
   ```

   The value is now on your clipboard. That is `FIREBASE_SERVICE_ACCOUNT_BASE64`.
3. **Delete the downloaded `.json` file** once it is stored in your password manager or host. Never put it inside the project folder (`.gitignore` blocks it as a safety net).
4. **Revoke old keys:** open <https://console.cloud.google.com/iam-admin/serviceaccounts> (same project) → `firebase-adminsdk-…@…` → **Keys** tab → delete every key **except** the one you just created (check its creation date).

### 2c. Sign-in providers

**Build → Authentication → Sign-in method:**

- **Email/Password**: Enable.
- **Google**: Enable, and set a support email.
- **GitHub**: needs step 3 first.

**Authentication → Settings → Password policy:** enable it, with a minimum length of 8 and "Require numeric character". The app already checks this on signup, but this enforces it server-side too.

**Authentication → Templates:** password reset and email verification emails come from here. Set the **sender name** to `PrepBuddy`, and optionally the reply-to address. The app sends users back to `/login` (after a reset) and `/onboarding` (after verifying), so those links only work on domains listed under *Authorized domains* (2d).

### 2d. Authorized domains

**Authentication → Settings → Authorized domains → Add domain:** add your Vercel domain (e.g. `prepbuddy.vercel.app`) and any custom domain. `localhost` is there by default. Pop-up sign-in fails on any domain not listed here.

### 2e. Optional hardening: restrict the web API key

<https://console.cloud.google.com/apis/credentials> → the "Browser key (auto created by Firebase)" → **Application restrictions: Websites** → add `https://your-app.vercel.app/*`, `http://localhost:5173/*` and `https://<project>.firebaseapp.com/*`.

---

## 3. GitHub OAuth app (for "Sign in with GitHub")

1. In Firebase **Authentication → Sign-in method → Add provider → GitHub**, copy the **callback URL** it shows (`https://<project>.firebaseapp.com/__/auth/handler`).
2. On GitHub: **Settings → Developer settings → OAuth Apps**.
   - If the old PrepBuddy app exists: open it → **Generate a new client secret** → delete the old secret.
   - Otherwise: **New OAuth App**. Homepage URL = your Vercel URL; **Authorization callback URL** = the Firebase callback from step 1.
3. Paste the **Client ID** and **Client secret** into the Firebase GitHub provider → **Save**.

These live only in Firebase, not in either `.env`.

---

## 4. Gemini → `GEMINI_API_KEY`

1. Go to <https://aistudio.google.com/apikey> → **Create API key** (choose or create a Google Cloud project).
2. Copy it. That is `GEMINI_API_KEY`.
3. **Delete the old key** on the same page (and/or in Cloud Console → APIs & Services → Credentials).
4. Optional: in Cloud Console → Credentials → the key → **API restrictions → Restrict key → Generative Language API**.

Without this key the app still works, using the built-in offline question bank and scoring.
If Google retires a model, set `GEMINI_MODELS` (e.g. `gemini-2.5-flash-lite,gemini-2.5-flash`) to current model names. No code change is needed.

---

## 5. Cloudinary → resume and avatar storage

1. Sign in at <https://console.cloudinary.com>.
2. **Settings (gear) → API Keys → Generate New API Key.** Copy the **Cloud name**, **API Key** and **API Secret**:
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
3. **Deactivate or delete the old API key** on the same page.

Resumes are now uploaded as **authenticated** (private) assets and only served through the API with a signed URL. No extra Cloudinary setting is needed.
Optional: without Cloudinary, interviews still work (the resume is read but not stored), and avatar upload returns "not configured".

---

## 6. Gmail app password → contact form

1. The Google account that sends the mail needs **2-Step Verification** on: <https://myaccount.google.com/security>.
2. Create an app password at <https://myaccount.google.com/apppasswords>, named `PrepBuddy`. Copy the 16 characters (no spaces).
3. **Revoke the old PrepBuddy app password** on the same page if it is listed.
4. Values:
   - `SMTP_USER` = that Gmail address
   - `SMTP_PASS` = the 16-character app password
   - `EMAIL_RECEIVER` = where contact messages should arrive (can be the same address)

Optional: without these, the contact form returns "Email service is not configured".

---

## 7. Run it locally

Use Node **24 LTS** (`node -v`). Then, from the repo root:

```powershell
Copy-Item server\.env.example server\.env
```

```powershell
Copy-Item client\.env.example client\.env
```

Fill in both `.env` files with the values from steps 1–6. In `server\.env`, keep `CLIENT_ORIGINS=http://localhost:5173`. In `client\.env`, set `VITE_API_URL=http://localhost:5000`.

```powershell
cd server; npm install; npm run dev
```

In a second terminal:

```powershell
cd client; npm install; npm run dev
```

Open <http://localhost:5173>. The server log should print
`Features: ai=true uploads=true email=true`. Any `false` there means that credential is missing.

---

## 8. Deploy the API on Render

1. Push this branch to GitHub and merge it into `main`.
2. Render → **New → Blueprint** → select the repo. Render reads `render.yaml` and creates `prepbuddy-api`.
3. Fill in the secret variables it asks for:

   | Variable | Value |
   |---|---|
   | `MONGO_URL` | step 1 |
   | `FIREBASE_SERVICE_ACCOUNT_BASE64` | step 2b |
   | `GEMINI_API_KEY` | step 4 |
   | `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | step 5 |
   | `SMTP_USER` / `SMTP_PASS` / `EMAIL_RECEIVER` | step 6 |
   | `CLIENT_ORIGINS` | your Vercel URL, e.g. `https://prepbuddy.vercel.app` (fill in a placeholder now and update it after step 9) |

4. Deploy. Open `https://<your-api>.onrender.com/api/health`. You should see `{"ok":true,"db":true,"auth":true}`.

If the server refuses to start, its log names the missing or invalid variable. The server checks its config at startup and won't run half-configured.

> **Render free tier sleeps** after 15 minutes idle, and the first request then takes about 50 seconds. Use a paid instance for anything real.
> **Other hosts:** `server/Dockerfile` builds a production image (Node 24, non-root, health check). Pass the same environment variables.

---

## 9. Deploy the web app on Vercel

1. Vercel → **Add New → Project** → import the repo.
2. **Root Directory: `client`**. The framework is detected as Vite.
3. **Environment Variables**: all `VITE_FIREBASE_*` values from 2a, plus
   `VITE_API_URL` = your Render URL, e.g. `https://prepbuddy-api.onrender.com` (no trailing slash).
4. Deploy. `client/vercel.json` adds the SPA routing and security headers.

> Vite builds env values into the bundle at build time. After changing any `VITE_*` variable, **redeploy**.

---

## 10. Connect them and verify

1. Render → `CLIENT_ORIGINS` = the exact Vercel URL(s), comma-separated, no trailing slash
   (e.g. `https://prepbuddy.vercel.app,https://www.yourdomain.com`). Save; Render redeploys.
2. Firebase → Authorized domains includes the Vercel domain (2d).
3. Smoke test on the live site:
   - [ ] Sign up with email, then log out and log in again
   - [ ] Google and GitHub sign-in
   - [ ] Create an interview with a PDF resume
   - [ ] Answer all questions and check that the report shows scores, summary, strengths and improvements
   - [ ] Refresh mid-interview: it resumes at the next unanswered question
   - [ ] Dashboard chart and history
   - [ ] Profile save and avatar upload
   - [ ] Contact form email arrives

If the browser console shows a **CORS** error, `CLIENT_ORIGINS` doesn't exactly match the site's origin (check `https`, `www`, and trailing slashes).

---

## Secret hygiene from now on

- Secrets live only in: your password manager, Render's environment settings, and your local `server/.env` (gitignored).
- `client/.env` holds **public** values only. Anything with a `VITE_` prefix ships to every browser.
- If a secret ever leaks (committed, pasted, screenshotted): rotate it at the provider first, then update Render, then redeploy.
- CI (`.github/workflows/ci.yml`) runs lint, tests, build and `npm audit` on every push and PR.

---

## 11. Error tracking with Sentry (optional, recommended)

1. Sign up at <https://sentry.io> (the free tier is enough) and create **two projects**: platform **Node.js** (`prepbuddy-api`) and **React** (`prepbuddy-web`).
2. Copy each project's **DSN** (Settings → Client Keys).
   - Server: Render env var `SENTRY_DSN` (and optionally `SENTRY_ENVIRONMENT=production`).
   - Client: Vercel env var `VITE_SENTRY_DSN`, then redeploy.
3. Trigger a test error and confirm it appears in Sentry.

Privacy is built in: only unexpected (5xx) server errors are sent; request bodies, cookies and auth headers are stripped; users are identified only by an opaque id; no session replay. With no DSN set, nothing is sent.

## 12. Analytics with Vercel Web Analytics (optional)

Vercel project → **Analytics** tab → **Enable**, then redeploy. The app already includes the `<Analytics />` component. It is cookieless (no consent banner needed), and interview ids are stripped from URLs before they're sent.

## 13. Vector search for RAG (optional; improves retrieval at scale)

PrepBuddy grounds its questions and feedback in a knowledge base (`server/knowledge/*.md`) and in each user's own resume, using **retrieval-augmented generation**:

```
markdown notes / resume  ->  chunker (≈900 chars, 150 overlap, heading-aware)
                         ->  Gemini embeddings (gemini-embedding-001, 768 dims)
                         ->  MongoDB "knowledge_chunks" (vector store, owner-scoped)
question / answer        ->  embed query -> top-k similar chunks -> added to the Gemini prompt
```

- The knowledge base is indexed automatically on first boot. After editing the notes, run `npm run kb:ingest` (unchanged files are skipped).
- Without `GEMINI_API_KEY`, a local hashing embedder keeps RAG working (keyword-level matching, zero cost).
- By default, search runs in-process (exact cosine similarity), which is fine for thousands of chunks. To use **Atlas Vector Search**:
  1. Set `VECTOR_SEARCH_INDEX=knowledge_vector_index` on Render (and locally).
  2. Run `npm run kb:ingest` once against the production `MONGO_URL`. It creates the index; if your cluster doesn't allow that, it prints the JSON to paste into **Atlas → Atlas Search → Create Search Index → Vector Search → JSON editor** on collection `knowledge_chunks`.
  3. Wait until the index status is *Active*. If the index is ever unavailable, the server falls back to in-process search automatically.
- Resume chunks are private: every vector query is filtered by owner, and the same guard that protects interviews and reports also applies here.

## 14. Database backups

MongoDB Atlas **M0 (free) has no automatic backups.** Choose one:

- **Recommended for real users:** upgrade to a dedicated tier (M10+) and turn on **Cloud Backup** (Atlas → cluster → Backup). You get point-in-time restore.
- **Free option:** run the built-in logical backup weekly, and before every risky change:

  ```powershell
  cd server; npm run backup -- --out "D:\PrepBuddyBackups"
  ```

  Restore (test against a scratch database first):

  ```powershell
  cd server; npm run restore -- "D:\PrepBuddyBackups\prepbuddy-<timestamp>" --drop
  ```

Backups contain personal data. Keep them on an encrypted drive, never in the repo (`backups/` is gitignored), and delete ones older than 30 days, which is what the Privacy Policy promises.

## 15. Before you launch: legal pages

`/privacy` and `/terms` describe what the app actually does (providers, camera and mic handling, retention, deletion). Read both before going live, adjust the governing law in the Terms if you're not based in India, and get legal advice if you plan to charge money or handle data at scale. Note that on Gemini's **free tier**, Google may use submitted content to improve its products. Enable billing on the Gemini API project if you want to avoid that, and keep the Privacy Policy consistent with your choice.


## 16. Background grading worker

Answers are graded by a background worker (see DESIGN.md §5). On the free plan it runs **inside the API service**, so nothing extra is needed. Note that Render's free plan sleeps when idle: grading jobs queued just before it sleeps resume when it wakes, because the jobs are stored in MongoDB.

To scale later: create a second Render **Background Worker** service from the same repo, with root `server`, start command `npm run worker` and the same environment variables. Then set `WORKER_IN_API=false` on the API service.

## 17. Measure the AI grader with your key

Once `GEMINI_API_KEY` is set, run this locally:

```powershell
cd server; npm run eval -- --repeats 3
```

It makes about 60 Gemini calls (fine on the free tier). Put the resulting numbers in the README's "Measuring the grader" table: it's a strong talking point in interviews.
