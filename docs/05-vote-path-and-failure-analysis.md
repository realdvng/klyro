# Klyro — Check: Full Path of One Vote & Failure-Mode Analysis

> **Goal:** Trace a single vote end-to-end—from the moment a participant taps an option on their phone to the moment the bar chart updates on the presenter's projector screen—and identify **what can fail at every step**, its user impact, and how Klyro detects and recovers from it.

---

## 1. End-to-End Vote Path Diagram

```mermaid
flowchart TD
    S1["1. Phone UI Tap<br/>Participant taps Option B"] --> S2["2. Network Ingress<br/>HTTPS PUT over Cellular/Wi-Fi -> TLS/Proxy"]
    S2 --> S3["3. API Validation & Auth<br/>Verify Participant Token, Session Active, Q Active, Unlocked, Option in Q"]
    S3 --> S4["4. Database Commit<br/>Upsert row in votes + bump session version"]
    S4 --> S5["5. Aggregate & Publish<br/>Compute/coalesce counts -> Publish results.updated to Broker"]
    S5 --> S6["6. Real-Time Delivery<br/>WebSocket / SSE push over Presenter connection"]
    S6 --> S7["7. Presenter Screen Render<br/>Check monotonic version, update state, animate chart"]

    S1 -. "Fail: Double-tap, offline device, stale UI question" .-> F1["Mitigate: Disable button in-flight, retry queue, 409 resync"]
    S2 -. "Fail: DNS/TLS drop, captive Wi-Fi, proxy timeout" .-> F2["Mitigate: Idempotent PUT, client timeout + backoff retry"]
    S3 -. "Fail: Invalid token, session ended, question switched/locked, rate limit" .-> F3["Mitigate: 401/409/410/429 structured errors + client state resync"]
    S4 -. "Fail: Pool exhaustion, deadlock, constraint error, DB crash" .-> F4["Mitigate: Bounded TX, ON CONFLICT upsert, short retries, 503"]
    S5 -. "Fail: Broker down, burst flood, dropped publish" .-> F5["Mitigate: Debounced coalescer (150ms), log error, DB remains source of truth"]
    S6 -. "Fail: Presenter WS/SSE dropped, firewall blocks WS, stale tab" .-> F6["Mitigate: Heartbeat, auto-reconnect + GET /results snapshot, polling fallback"]
    S7 -. "Fail: Out-of-order frame, NaN %, React/DOM exception" .-> F7["Mitigate: Ignore version <= lastSeenVersion, ErrorBoundary, zero-vote guard"]
```

---

## 2. Step-by-Step Trace & Failure Matrix

### Step 1 — Participant Phone UI Tap
- **Happy Path:** Participant taps Option B (`opt-2`). Phone UI immediately marks Option B as "submitting" (optimistic or pending spinner), disables duplicate tap triggers for ~300 ms, and dispatches `PUT /api/v1/sessions/{sessionId}/questions/{questionId}/vote` with `X-Participant-Token` and `{ "option_id": "opt-2" }`.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Accidental double-tap** | Impatient tap or touchscreen bounce | Two simultaneous `PUT` requests | Client pending flag + server logs | Client disables/debounces button while in-flight; server uses idempotent `PUT` + DB unique constraint `(session_id, question_id, participant_id)` so at most 1 row exists. |
| **Phone is offline / airplane mode** | Poor lecture-hall signal | Request fails immediately (`TypeError` / network error) | `navigator.onLine` / fetch rejection | Show inline "No connection — tap to retry" banner; do not falsely show "Vote recorded!" until `200 OK` arrives. |
| **Stale UI showing previous question** | Presenter clicked "Next" while phone missed the push event | Phone submits vote for Q1 when Q2 is now active | Server responds `409 QUESTION_NOT_ACTIVE` | Phone automatically triggers `GET /sessions/{id}/state`, transitions UI to Q2, and explains "Question changed—please vote on the current question." |
| **Cleared browser storage** | Private/incognito tab closed or storage wiped | Missing `X-Participant-Token` | Client check before request | Prompt fast one-tap re-join with cached `join_code` from URL (`/join/K7M9P2`). |

---

### Step 2 — Network Transport (Phone -> Edge / Load Balancer -> API)
- **Happy Path:** Request travels over 4G/5G or venue Wi-Fi, terminates TLS at the reverse proxy/CDN, and reaches an API worker with a unique `X-Request-ID`.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Venue Wi-Fi saturation / packet loss** | 400 attendees joining & tapping at once | High latency or dropped TCP packets | Client request timeout (e.g., 5 s) | Abort fetch after 5 s; retry automatically up to 2 times with jittered backoff (since `PUT` is idempotent). |
| **Response lost after server commits** | Network drops *after* server writes DB but *before* phone gets `200 OK` | Phone thinks vote failed even though DB saved it | Client timeout | Safe to retry `PUT`! `ON CONFLICT DO UPDATE` writes the exact same `option_id` cleanly without double-counting. |
| **Shared NAT false rate-limit** | Entire classroom shares 1 public IPv4 address | Legitimate students get `429 Too Many Requests` | HTTP `429` spike on one IP | Rate-limit votes primarily by **`participant_token`** (e.g., 10 req/10s), keeping IP limits generous for shared NATs. |

---

### Step 3 — API Server Validation & Authorization
- **Happy Path:** API hashes `X-Participant-Token`, verifies the participant belongs to `sessionId`, checks that `session.status == 'active'`, `session.active_question_id == questionId`, `session.voting_locked == false`, and `option_id` belongs to `questionId`.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Forged or invalid participant token** | Tampered header or cross-session token | Unauthorized vote attempt | `0` matching rows in `participants` | Return `401 INVALID_PARTICIPANT_TOKEN`; client prompts re-join. |
| **Session ended right before tap** | Presenter ended session 200 ms earlier | Vote cannot be accepted | `session.status == 'ended'` | Return `410 SESSION_ENDED`; phone displays "Session has ended." |
| **Voting locked mid-tap** | Presenter locked poll just before request arrived | Vote rejected | `session.voting_locked == true` | Return `409 VOTING_LOCKED`; phone disables options and shows "Voting is locked." |
| **Tampered `option_id` from another question** | Buggy client or malicious payload | Corrupt aggregate counts if unchecked | FK / ownership query fails | Validate `options.question_id == questionId`; return `422 INVALID_OPTION`. |
| **API process crash / OOM** | Unhandled exception or memory spike | `502 Bad Gateway` to phone | Health check failure, 5xx alerts | Stateless API workers behind load balancer; retry hits healthy instance. |

---

### Step 4 — Database Write & Commit
- **Happy Path:** Inside a short transaction:
  1. Upsert `votes` on `(session_id, question_id, participant_id)`.
  2. Increment `sessions.version = sessions.version + 1` (or compute aggregate version).
  3. Commit transaction, then return `200 OK` to the phone.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Row lock contention on `sessions.version`** | 200 voters concurrently updating the single `sessions` row | Serialized writes, rising p99 latency | DB lock-wait metrics & slow query logs | **Critical design optimization:** Keep vote upsert separate from `sessions` row lock, OR use an in-memory/Redis monotonic sequence per session (or `pg_sequence`) so 500 concurrent `votes` inserts never contend on a single `sessions` row! |
| **DB connection pool exhausted** | Traffic spike exceeds `max_connections` | Requests queue and time out (`503`) | Pool wait-time / saturation alarms | Use pooled connections (e.g., PgBouncer / app pool bounded per worker) + short query timeouts (2 s) + fast fail `503` with `Retry-After`. |
| **Serialization failure / deadlock** | Concurrent transaction conflict | Transaction aborted by Postgres | SQLSTATE `40001` / `40P01` | Transparently retry the small transaction up to 3 times inside the API handler before returning `503`. |
| **DB primary unavailable** | Hardware failure or disk full | All writes fail | DB readiness probe fails | Return `503 Service Unavailable`; phone shows retry prompt; DB remains consistent (no partial writes). |

---

### Step 5 — Aggregation & Real-Time Broker Publish
- **Happy Path:** After DB commit, the server schedules/triggers an aggregate calculation for `(session_id, question_id)` (coalesced across a 100–250 ms window during bursts) and publishes `results.updated` with `{ version, total_votes, options: [...] }` to the broker channel `session:{sessionId}`.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Broadcast storm during 500-person burst** | Sending 500 full `results.updated` messages in 1 second | CPU/network saturation, sluggish presenter browser | Event loop lag / outbound frame rate metric | **Coalescing / debouncing:** Mark `(sessionId, questionId)` dirty and flush at most once every 150 ms; always send the latest authoritative DB aggregate. |
| **Broker (Redis / in-memory pub/sub) unreachable or drops message** | Broker restart or transient socket error | Vote is safely in DB, but presenter screen does not update immediately | Publish error logged + metric `realtime.publish_failures` | Vote HTTP `200 OK` still succeeds (DB is source of truth). Presenter's periodic reconciliation poll (e.g., every 10 s as safety net, or on reconnect) fetches `GET /results` so UI heals automatically. |
| **Stale aggregate race (out-of-order async queries)** | Query A (5 votes) finishes slower than Query B (6 votes) and publishes after Query B | Presenter bar chart briefly jumps backward (6 -> 5) | Out-of-order `version` / timestamp | Compute `(version, counts)` atomically or attach a monotonic sequence number generated at publish time; presenter ignores any message with `version <= lastSeenVersion`. |

---

### Step 6 — Real-Time Delivery to Presenter Browser
- **Happy Path:** Broker pushes the `results.updated` JSON frame down the presenter's open WebSocket or SSE connection.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Corporate/campus firewall blocks WebSockets** | Strict proxy strips `Upgrade: websocket` | Presenter never receives live updates | WS handshake fails / times out | Prefer **SSE over HTTPS** or automatically fall back from WS -> SSE -> 2s HTTP polling (`GET /results`). |
| **Silent half-open TCP connection** | Presenter laptop switched Wi-Fi or slept briefly | Server thinks socket is open; presenter sees frozen chart | Missing heartbeat `ping` for > 30 s | Server sends `ping` every 20 s; client sets a 30 s watchdog timer and forces reconnect + `GET /results` snapshot when missed. |
| **Multiple presenter tabs open** | Presenter opened live view on laptop and projector | One tab lags or double-subscribes | N/A (expected use case!) | Broker fans out `session:{sessionId}` to **all** authorized presenter connections for that session; both stay identically synced. |

---

### Step 7 — Presenter Screen State Reconciliation & Chart Render
- **Happy Path:** Presenter client verifies `event.version > lastSeenVersion`, updates reactive state, recalculates percentages (`count / total_votes * 100`), and smoothly animates the bar chart.

| What Can Fail | Root Cause | Impact | Detection | Mitigation / Recovery |
| :--- | :--- | :--- | :--- | :--- |
| **Division by zero when `total_votes == 0`** | New question starts with 0 votes | `NaN%` displayed on projector | Unit tests + UI bug | Explicitly guard `total_votes === 0 ? 0 : (count / total_votes) * 100`. |
| **Event belongs to previous question** | Delayed `results.updated` for Q1 arrives right after presenter switched to Q2 | Chart flashes Q1 counts under Q2 prompt | `event.data.question_id !== currentQuestion.id` | Filter/discard any `results.updated` whose `question_id` does not match the UI's currently displayed question. |
| **Frontend rendering exception** | Unexpected payload shape or chart library error | Blank white screen on projector mid-talk | Browser console / React ErrorBoundary | Wrap live chart in an ErrorBoundary with fallback tabular view + "Reload Results" recovery. |

---

## 3. Summary Invariants (Design Rules Derived from This Trace)

1. **DB is the single source of truth:** Never acknowledge a vote (`200 OK`) before DB commit, and never rely solely on in-memory counters that can be lost on restart.
2. **Every vote mutation is idempotent:** `PUT` + unique constraint `(session_id, question_id, participant_id)` makes retries safe across flaky mobile networks.
3. **Avoid single-row lock contention on `sessions` during vote bursts:** Use `pg_sequence` or broker-assigned monotonic versions rather than locking the `sessions` row on every vote write.
4. **Real-time push is an optimization, not a single point of failure:** Every client can recover full state at any moment via `GET /state` or `GET /results`.
