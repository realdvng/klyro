# Klyro — Functional & Non-Functional Requirements

> **Document Scope:** Phase 0 Design Specification  
> **Release Target:** MVP (Multiple Choice Only), with explicit extension points for Word Cloud, Rating, and Q&A.

---

## 1. Functional Requirements (FR)

### 1.1 Presenter Accounts & Authentication (`FR-AUTH`)
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-AUTH-01` | Presenters can register using a valid email address, display name, and password. | Must | Duplicate email returns `409 Conflict`; password is hashed with Argon2id or bcrypt; validation errors return structured field details. |
| `FR-AUTH-02` | Presenters can log in and log out. | Must | Valid credentials issue a session/JWT token; invalid credentials return `401 Unauthorized` with a generic error message (no user enumeration). |
| `FR-AUTH-03` | Only authenticated presenters can create, modify, or delete presentations and start/stop sessions. | Must | Unauthenticated requests to presenter endpoints fail with `401`; accessing another user's presentation fails with `403` (or `404` to avoid ID probing). |

### 1.2 Presentation & Question Authoring (`FR-AUTHZ` / `FR-DECK`)
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-DECK-01` | Presenters can create, list, rename, and delete presentations. | Must | Deleting a presentation cascades or archives safely without breaking historical audit rules defined in schema; active sessions block deletion or end gracefully. |
| `FR-DECK-02` | Presenters can add, edit, reorder, and delete questions within a presentation. | Must | Each question has a `type` (`multiple_choice` in MVP), prompt text, optional settings, and deterministic `position` order. |
| `FR-DECK-03` | Multiple-choice questions support 2 to 10 ordered answer options. | Must | Attempting to activate a multiple-choice question with fewer than 2 options is rejected with `422 Unprocessable Entity` (or validation warning on save). |
| `FR-DECK-04` | The authoring model cleanly supports future question types (`word_cloud`, `rating`, `qa`). | Should | `questions.type` uses an extensible enum/text discriminator and `questions.settings` JSONB holds type-specific configuration without breaking MVP queries. |

### 1.3 Live Sessions & Short-Code Joining (`FR-SESS`)
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-SESS-01` | A presenter can launch a live **session** from a presentation. | Must | Creates a new `sessions` record with status `waiting` (or `active` on first question) and a unique short `join_code`. |
| `FR-SESS-02` | Running a presentation multiple times creates separate sessions with isolated votes. | Must | Re-running a presentation generates a new `session_id` and `join_code`; past session results remain intact and viewable. |
| `FR-SESS-03` | Join codes are short, human-readable, case-insensitive, and exclude visually ambiguous characters. | Must | 6-character code from unambiguous alphabet (e.g., `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, excluding `0/O`, `1/I/L`); normalized uppercase on lookup. |
| `FR-SESS-04` | Presenters can advance to any question, lock/unlock voting on the active question, and end the session. | Must | Changing `active_question_id` or `voting_locked` persists to DB and pushes state updates to all connected participants and presenter screens. |
| `FR-SESS-05` | Participants can join a live session using only the short join code (no login/account). | Must | `POST /api/v1/sessions/join` validates code & active status, creates a `participants` row, and returns an opaque participant token + current session state. |
| `FR-SESS-06` | Returning participants on the same browser/device keep their identity for that session. | Must | Re-joining with a valid existing participant token for that session returns the existing participant record and their prior vote(s) rather than creating a duplicate voter. |
| `FR-SESS-07` | Ended sessions reject new joins and new votes. | Must | Joining an ended session returns `410 Gone` (or `404`/`409` with clear `SESSION_ENDED` code); voting returns `409 Conflict`. |

### 1.4 Voting & Live Results (`FR-VOTE`)
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-VOTE-01` | Participants can submit a vote for one option on the currently active, unlocked question. | Must | Vote is persisted in `votes` only if `session.status == 'active'`, `question.id == session.active_question_id`, `voting_locked == false`, and `option.question_id == question.id`. |
| `FR-VOTE-02` | By default, each participant gets one vote per question; changing a vote updates the existing vote (configurable or default single-vote upsert). | Must | Database enforces uniqueness on `(session_id, question_id, participant_id)`. Resubmitting replaces the chosen `option_id` when `allow_vote_change` is enabled, or returns `409 ALREADY_VOTED` if disabled. |
| `FR-VOTE-03` | Results update live on the presenter's screen without manual page refresh. | Must | Presenter UI receives pushed `results.updated` events containing per-option counts, total votes, and version/sequence number. |
| `FR-VOTE-04` | Presenter can view a snapshot of results on initial load and after reconnect. | Must | `GET /api/v1/sessions/{sessionId}/results` returns authoritative DB-backed counts and sequence version so client state never drifts permanently. |
| `FR-VOTE-05` | Presenter can toggle whether results are shown or hidden on the projection view (optional anti-bandwagon mode). | Could | UI/session flag `results_visible`; server continues aggregating votes while presenter screen hides bars until revealed. |

---

## 2. Non-Functional Requirements (NFR)

### 2.1 Performance & Latency (`NFR-PERF`)
| ID | Category | Target | Measurement & Rationale |
| :--- | :--- | :--- | :--- |
| `NFR-PERF-01` | Vote API Response Time | **p95 < 150 ms**, **p99 < 300 ms** (server processing) | Phone tap feels instant on mobile networks. |
| `NFR-PERF-02` | End-to-End Result Propagation | **p95 < 500 ms**, **p99 < 1000 ms** from vote HTTP response to presenter chart update | "Live" feel during a talk or classroom poll. |
| `NFR-PERF-03` | Join Page Load & Join API | First contentful paint < 1.5 s on 4G; `POST /join` **p95 < 200 ms** | Audience joins simultaneously when presenter shows the code. |
| `NFR-PERF-04` | Broadcast Throttling / Coalescing | Max 4–10 push frames/sec per session under burst | If 300 people vote in 2 seconds, coalesce aggregates into 100–250 ms windows rather than sending 300 redundant full payloads to the presenter. |

### 2.2 Scalability & Concurrency (`NFR-SCAL`)
| ID | Category | Target | Design Implication |
| :--- | :--- | :--- | :--- |
| `NFR-SCAL-01` | Session Audience Size | MVP supports up to **500 concurrent participants** in a single session | Connection pooling, indexed queries, coalesced broadcasts, and lightweight participant payloads. |
| `NFR-SCAL-02` | Platform Concurrency | Support **100 concurrent active sessions** (~10,000 connected clients) on baseline deployment | Stateless API nodes + Pub/Sub (e.g., Redis) if scaled beyond 1 instance; single-instance in-memory broker works cleanly in Phase 1 as long as abstracted behind an interface. |
| `NFR-SCAL-03` | Burst Tolerance | Handle 200 votes/sec burst per session without dropped writes | Bounded DB transaction scope; avoid lock contention on hot `sessions` rows during vote writes. |

### 2.3 Reliability, Availability & Consistency (`NFR-REL`)
| ID | Category | Target | Design Implication |
| :--- | :--- | :--- | :--- |
| `NFR-REL-01` | Vote Durability | **Zero silent vote loss** once HTTP `200`/`201` is returned | Vote is committed to durable storage *before* acknowledging to the participant phone. |
| `NFR-REL-02` | Eventual UI Consistency | Presenter screen converges to exact DB counts within 2 s after any transient network drop | Every `results.updated` push carries a monotonic `version` (or timestamp/sequence); clients fall back to `GET /results` on reconnect or gap detection. |
| `NFR-REL-03` | Graceful Degradation | If WebSocket/SSE fails (corporate firewall), clients fall back to adaptive HTTP polling (e.g., every 2 s) | Core polling functionality remains usable even in strict enterprise/school Wi-Fi networks. |

### 2.4 Security & Abuse Prevention (`NFR-SEC`)
| ID | Category | Target | Design Implication |
| :--- | :--- | :--- | :--- |
| `NFR-SEC-01` | Transport Security | TLS 1.2+ (HTTPS / WSS) everywhere in production | Prevents token/code sniffing on public conference Wi-Fi. |
| `NFR-SEC-02` | Opaque Participant Identity | Cryptographically random 128-bit+ token (stored hashed or signed) | Prevents guessing another participant's `participant_id` to forge or overwrite their vote. |
| `NFR-SEC-03` | Authorization Isolation | Strict ownership checks on all presenter routes; session-scoped checks on participant routes | Participant token for Session A cannot vote in or read Session B. |
| `NFR-SEC-04` | Rate Limiting | Per-IP and per-token limits: e.g., `join` ≤ 10 req/min/IP (burst-friendly for shared NAT/classroom Wi-Fi!), `vote` ≤ 10 req/10s/participant | Careful! A whole classroom shares one public NAT IP—never block 100 students behind school Wi-Fi on `join` with an overly strict per-IP limit; distinguish join bursts from brute-force code guessing. |
| `NFR-SEC-05` | Input Sanitization | Strict length limits & XSS-safe rendering for titles, prompts, options, and future text inputs | Essential before Word Cloud / Q&A are added in later phases. |

### 2.5 Usability, Accessibility & Observability (`NFR-UX` / `NFR-OBS`)
| ID | Category | Target | Design Implication |
| :--- | :--- | :--- | :--- |
| `NFR-UX-01` | Mobile-First Participant UI | Works cleanly down to `320px` viewport width with ≥ `44x44px` tap targets | Large buttons prevent mis-taps on phones. |
| `NFR-UX-02` | Projector Readability | High-contrast presenter view readable from the back of a room | Large typography, color-blind-safe palette + percentage/count labels (not color alone). |
| `NFR-UX-03` | Accessibility | WCAG 2.1 AA compliance (keyboard navigation, ARIA live regions for status) | Screen-reader compatibility for both presenters and participants. |
| `NFR-OBS-01` | Structured Logging & Request Tracing | Every request carries `X-Request-ID`; structured JSON logs for errors and state transitions | Enables tracing a single vote from API ingress to DB commit and broadcast. |
| `NFR-OBS-02` | Core Metrics | Track active sessions, connected sockets, vote latency p50/p95/p99, DB errors, and dropped pushes | Required for Phase 1+ load testing and production diagnostics. |

---

## 3. Future Question Types Readiness Matrix

To avoid schema rewrites when adding Word Cloud, Rating, and Q&A later:

| Question Type | Phase | `questions.settings` (JSON) | `options` Table Used? | `votes` Storage Pattern |
| :--- | :--- | :--- | :--- | :--- |
| `multiple_choice` | **MVP (Phase 1)** | `{"allow_multiple": false, "allow_change": true}` | **Yes** (2–10 options) | `option_id` FK set; `payload` null |
| `word_cloud` | Later | `{"max_words_per_user": 3, "max_length": 30}` | No | `option_id` null; `payload = {"text": "fast"}` |
| `rating` | Later | `{"min": 1, "max": 5, "labels": {"1": "Low", "5": "High"}}` | No | `option_id` null; `payload = {"value": 4}` |
| `qa` | Later | `{"allow_anonymous": true, "allow_upvotes": true}` | No | Separate `qa_entries` / `qa_upvotes` or `payload` (decided when designing Q&A) |
