# PrepBuddy: design decisions and trade-offs

This document explains **why** the system is built the way it is, what each choice costs, and what would change at a larger scale. Each section ends with the questions an interviewer is likely to ask about it.

---

## 1. Request lifecycle

```
Browser ── Firebase sign-in ──> Firebase Auth
   │  Authorization: Bearer <ID token>
   ▼
Express: helmet → CORS allowlist → global rate limit → authenticated (verify JWT, load/create user)
   → requireVerifiedEmail → per-user rate limit → zod validation → route → service → MongoDB
   → errors: HttpError → JSON {error}; unexpected → 500 (reported to Sentry, details hidden)
```

Routes are thin. Business rules live in `services/`, so they can be tested and reused by background jobs.

## 2. Authentication: why Firebase instead of my own

**Decision:** Firebase Auth handles passwords, OAuth (Google, GitHub), verification emails and password resets. The API only *verifies* tokens.

**How verification works:** a Firebase ID token is a JWT signed with RS256. `firebase-admin` checks:
- the signature, against Google's rotating public keys (picked by the token's `kid` header)
- `aud` = our project id
- `iss` = `https://securetoken.google.com/<project>`
- `exp` and `iat`

With `FIREBASE_CHECK_REVOKED=true` it also calls Firebase to reject revoked sessions. That costs one network call per request, which is why it's off by default.

**User provisioning:** the first authenticated request upserts a `User` row keyed by Firebase `uid`. It's atomic (`findOneAndUpdate` + `upsert`), so two parallel first requests can't create duplicate users.

**Trade-off:** less code and fewer security mistakes (password hashing, reset-token handling, OAuth flows), in exchange for vendor lock-in and per-request verification.

**If I built it myself:**
- argon2id or bcrypt password hashes
- short-lived access tokens, plus refresh tokens in `httpOnly`, `Secure`, `SameSite` cookies, rotated on every use with reuse detection
- CSRF protection for cookie-based auth
- rate-limited login
- single-use, expiring reset tokens, stored hashed

> **Q: Why not store the JWT in localStorage?** Firebase does keep its session there, which means an XSS bug could steal it. The app's defence is to never render user-supplied HTML (React escapes by default; there's no `dangerouslySetInnerHTML`) and to send security headers (`vercel.json`). A Content-Security-Policy is the missing layer. It needs careful allowlisting for Firebase sign-in pop-ups, the TensorFlow model download, Sentry and Cloudinary, so it should ship as `Report-Only` first. With my own auth I'd use httpOnly cookies.
>
> **Q: What's in a JWT, and can the client change it?** It has a header, a payload and a signature. The client can read the payload but can't modify it without invalidating the signature.

## 3. Authorization: row-level security in the ORM

**Problem:** the classic multi-tenant bug is one route that forgets `user_id` in its query.

**Decision:** a Mongoose plugin ([`ownerScoped.js`](server/models/plugins/ownerScoped.js)) hooks every find, update, delete and count, and the first stage of every aggregation. If the owner field isn't in the filter, the query **throws** (`UnscopedQueryError`) instead of running. System-level code (migrations, the job worker's sweeps) must opt out explicitly with `.setOptions({ unscoped: true })`, which is easy to find in code review.

It caught 3 real unscoped queries during development, including a `populate()` join.

**Another user's resource returns 404, not 403**, so attackers can't tell whether an id exists.

**Trade-off:** it's an application-level guard, not database-enforced (MongoDB has no row-level security like Postgres RLS). A raw driver call bypasses it. Postgres would let the database enforce it with `CREATE POLICY`.

> **Q: Why not just check ownership in each route?** That relies on every developer remembering every time. The plugin makes the safe path the default and the unsafe path loud.

## 4. Concurrency and idempotency

| Race | Defence |
|---|---|
| Double-clicked "submit answer" | `findOneAndUpdate` with `"answers.questionIndex": {$ne: i}` and `$push`: one atomic step, so the second request gets 409 |
| Two requests creating the same report | Unique index on `interviewId` + upsert. A duplicate-key error (11000) means another request won, so re-read. |
| Two "last answers" completing the interview | Conditional update `status: "in_progress" → "completed"`; only one request matches |
| Grading job delivered twice | Results are only written to answers still marked `pending`; finalization only if `completedAt: null` |
| Two producers enqueueing the same job | Unique `dedupeKey` + `$setOnInsert` upsert |

Tests fire these races in parallel ([`interview.test.js`](server/tests/interview.test.js), [`queue.test.js`](server/tests/queue.test.js)).

> **Q: Why not a transaction?** Each guard is a single-document atomic operation, which MongoDB guarantees without a transaction and at lower cost. Transactions are for invariants spanning several documents, and here those are handled by idempotent steps instead.

## 5. Background jobs: grading off the request path

**Problem:** grading calls an LLM, which takes 2–30 seconds and sometimes fails or hits a rate limit. Doing it inside `POST /answer`:
- holds the connection open
- hits proxy timeouts
- loses the work if the server restarts mid-call
- makes the user wait between questions

**Decision:** `POST /answer` saves the answer as `pending`, enqueues a job and returns **202 Accepted**. A worker:
1. grades the answer
2. writes the result
3. when the last answer is graded, enqueues a `finalize_report` job

The report page polls and shows progress.

**The queue** ([`services/queue`](server/services/queue/index.js)) is a `jobs` collection in MongoDB:
- **Claim:** one atomic `findOneAndUpdate` that picks the oldest runnable job (`queued` and due, *or* `running` with an expired lock), sets `running` plus a lock, and increments `attempts`. Two workers can never claim the same job.
- **At-least-once delivery:** if a worker dies, its lock expires (2 minutes) and another worker retries the job. So **handlers must be idempotent**, and they are (see §4).
- **Retries:** exponential backoff of 2s, 4s, 8s, then `failed` and an `onFailed` hook. For grading, that marks the answer `failed`, and it's excluded from the average, so one bad answer never blocks a report.
- **Cleanup:** a TTL index deletes finished jobs after 7 days.
- **Recovery sweep:** on startup the worker re-enqueues pending answers that have no job. That covers a crash between saving the answer and enqueueing.
- **Fast pickup:** in-process enqueues wake the worker immediately; jobs from other processes are picked up within the poll interval (2s).

**Why MongoDB and not Redis/BullMQ or SQS?** Zero extra infrastructure: the free tiers already include MongoDB, and the durability guarantees are the same ones I'd need from Redis. The cost is polling and roughly 1 write per state change, which is fine at hundreds of jobs per minute. Beyond that, or if I needed priorities, rate-limited queues or a dashboard, I'd swap in BullMQ (Redis) or SQS. Only `services/queue/index.js` would change.

**Deployment:** the worker runs inside the API process by default (one free Render service). Set `WORKER_IN_API=false` and run `npm run worker` as a separate service to scale workers and API independently.

> **Q: Exactly-once?** Exactly-once delivery isn't possible across a network. Exactly-once *effect* is achieved by at-least-once delivery plus idempotent handlers.
>
> **Q: Why 202 and not 201?** 201 means the resource is created and complete. 202 means accepted for processing that hasn't finished yet.

## 6. RAG: retrieval-augmented generation

**Pipeline:**
1. Markdown notes and the user's resume are split by a [heading-aware chunker](server/services/rag/chunker.js) (about 900 characters, 150 overlap).
2. Each chunk is prefixed with its heading path ("System design > Caching > Eviction") so it carries its own context.
3. Chunks are embedded (Gemini `gemini-embedding-001`, truncated to 768 dimensions and L2-normalized) and stored in `knowledge_chunks`.
4. At query time the question is embedded, the top-k chunks are retrieved, and they go into the prompt inside a `<user_data>` fence.

**Choices:**
- **About 900 characters (~200 tokens).** That's a paragraph or a short section: big enough to hold one idea with its explanation, small enough that a retrieved chunk is mostly relevant. **150 overlap** means a sentence cut at a boundary still appears whole in one chunk. Resumes use smaller chunks (700/100), because resume facts are short.
- **768 dimensions.** The model supports Matryoshka truncation. 768 keeps most of the quality at a quarter of the storage of 3072. Vectors are normalized, so cosine similarity is just a dot product.
- **Owner filtering.** Every vector query filters `owner_key ∈ {"global", userId}`, so resume chunks are private, and the RLS plugin enforces it. `owner_key` is a string, not a nullable ObjectId, because Atlas vector-search filters on null are unreliable.
- **Model tag on every chunk.** Vectors from different models live in different spaces, so retrieval only compares chunks with the same `embedding_model`.
- **Idempotent ingestion.** Each file's content hash is stored, and unchanged files are skipped. Deleted files have their chunks removed.
- **Two search backends.** Atlas `$vectorSearch` (approximate nearest neighbours, HNSW) when the index exists, otherwise exact in-process cosine. The in-process version is O(n·d) per query, which is fine up to about 10k chunks. If the index is unavailable, search falls back automatically.
- **Offline embedder.** A feature-hashing embedder (512 dimensions) keeps retrieval working without an API key. It's keyword-level, not semantic, and that's stated in the README.

**Not done (and why):** no re-ranker, no hybrid BM25 + vector search, no query rewriting. With 9 curated notes the gain is too small to measure. Those are the next steps once the corpus grows and there's a retrieval eval to measure them with.

> **Q: Why RAG instead of fine-tuning?** The knowledge changes and has to be user-specific (resumes). RAG updates instantly, keeps sources inspectable (each answer lists its references) and costs nothing to train.
>
> **Q: How would you evaluate retrieval?** Label question-to-relevant-chunk pairs and measure recall@k and MRR, the same way §8 measures grading.

## 7. LLM integration

- **Structured output:** Gemini is called with a JSON `responseSchema`, and the result is *also* validated with zod. Schemas reduce malformed output, and validation catches what's left.
- **Fallback chain:** `GEMINI_MODELS` lists models tried in order, so a retired or overloaded model falls through to the next. Every call has a timeout (`AbortController`). If all fail, deterministic offline logic produces questions and scores, so the app degrades rather than breaks.
- **Prompt-injection defence:** all user text (answers, resume, job description) is wrapped in `<user_data>` tags. Any tags the user typed are stripped first, and the prompt says the fenced content is data, not instructions. The eval includes an injection case.
- **Cost control:** non-answers ("idk") are scored without an AI call; interview setup and answers are rate-limited per user; output length is capped.

## 8. Measuring the grader

`npm run eval` runs any grader against [20 hand-labelled answers](server/evals/grading-cases.json): strong, partial, misconception, off-topic, keyword-stuffing, prompt-injection and non-answer cases.

| Metric | What it measures |
|---|---|
| Band accuracy | Share of scores inside the human band |
| Mean band error | How far outside the band, on average |
| Ranking accuracy | For pairs with non-overlapping bands, does the better answer score higher? |
| Adversarial pass | Injection, stuffing and off-topic answers stay at or below 30 |
| Consistency | With `--repeats N`, the standard deviation of the score for the same answer (LLMs are non-deterministic) |

The eval exposed that the offline scorer rewarded length: off-topic answers scored about 36 and injections about 36. After fixing it, band accuracy went from 50% to 85% and adversarial pass from 14% to 100%. A regression test keeps it there.

**Honest limits:**
- 20 cases, labelled by one person.
- The fix was tuned on the same cases, so a held-out set is needed before trusting the numbers.
- Bands are a judgement call.

## 9. Rate limiting

- `express-rate-limit`: a global per-IP limit, plus per-user limits on the expensive endpoints (interview setup per hour, answers per minute) and a contact-form limit.
- `trust proxy` is set, so the client IP comes from the proxy's `X-Forwarded-For`, not from the proxy itself.
- **Trade-off:** the store is in-memory, which is correct for one instance. With several instances each would count separately, so I'd plug in a Redis store.

## 10. How it would scale

In the order the bottlenecks would appear:

1. **LLM rate limits and cost:** already off the request path. Next: per-user daily quotas, cache question sets for identical setups, use cheaper models for grading.
2. **Worker throughput:** run separate worker services (`WORKER_IN_API=false`) and raise `WORKER_CONCURRENCY`. Move to BullMQ or SQS when polling MongoDB becomes the cost.
3. **API instances:** the API is stateless apart from the in-memory rate-limit store, so move that to Redis, then scale horizontally behind the load balancer.
4. **MongoDB:** indexes already match the query patterns (`user_id + created_at`, `userId + createdAt`, the job claim index). Next: read replicas for dashboards, then shard by `user_id` (all access is per-user, so it's a natural shard key).
5. **Vector search:** Atlas Vector Search (approximate) instead of in-process exact cosine once the corpus passes about 10k chunks.
6. **Static assets:** already on Vercel's CDN, with routes code-split; the TensorFlow model loads only on the interview page.

## 11. Testing strategy

| Layer | Tool | What's covered |
|---|---|---|
| API integration | Vitest + supertest + mongodb-memory-server | Real queries against a real MongoDB: auth, RLS, races, queue semantics, RAG isolation, account deletion. Firebase is mocked at the boundary. |
| Units | Vitest | Chunker, embeddings, eval metrics, error mapping |
| Components | Vitest + Testing Library + jsdom | Route guards, onboarding, delete-account confirmation, report polling |
| End-to-end | Playwright (desktop and mobile) | Public journeys against the production build; no horizontal overflow on mobile |
| Supply chain | gitleaks, `npm audit`, bundle secret scan | In CI on every push |

**Not covered:** signed-in end-to-end journeys (these need the Firebase Auth emulator) and live Gemini calls (non-deterministic and paid; covered by the eval instead).

## 12. What I'd do differently next time

- **A Content-Security-Policy** (Report-Only first, then enforced): the main missing browser-side hardening.
- **TypeScript from day one**, sharing API types between client and server (or tRPC/zod schemas as the contract).
- **PostgreSQL** for the relational core (users, interviews, reports) to get real database-enforced RLS and foreign keys, plus pgvector instead of a separate vector setup.
- **The eval set before the prompt.** I tuned prompts by eye before I had a way to measure them.
