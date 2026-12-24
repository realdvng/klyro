# Klyro — REST Conventions & Real-Time Event Protocol

> **Base Path:** `/api/v1`  
> **Content-Type:** `application/json; charset=utf-8`  
> **Real-Time Transport:** WebSocket (`/ws/sessions/{sessionId}`) or Server-Sent Events (`/api/v1/sessions/{sessionId}/events`) — see Section 4.

---

## 1. REST Design Conventions

### 1.1 Naming & Resource Hierarchy
- **Plural, lowercase, kebab-case nouns** for collections: `/presentations`, `/questions`, `/options`, `/sessions`, `/votes`.
- **Action sub-resources** only for non-CRUD state transitions that carry domain semantics:
  - `POST /api/v1/sessions/join` (lookup by `join_code` + issue participant identity)
  - `POST /api/v1/sessions/{sessionId}/start`
  - `POST /api/v1/sessions/{sessionId}/end`
- **No trailing slashes**; UUIDs for resource IDs.

### 1.2 HTTP Methods & Semantics
| Method | Usage | Idempotent? | Typical Success Status |
| :--- | :--- | :--- | :--- |
| `GET` | Read resource or collection | Yes | `200 OK` |
| `POST` | Create resource or trigger state transition | Not guaranteed (unless `Idempotency-Key` or upsert) | `201 Created` or `200 OK` |
| `PATCH` | Partial update of fields (`title`, `prompt`, `active_question_id`) | Yes | `200 OK` |
| `PUT` | Full replacement / idempotent upsert (e.g., vote submission or option reorder) | Yes | `200 OK` / `201 Created` |
| `DELETE` | Delete resource | Yes (or `404` on repeat) | `204 No Content` |

### 1.3 Standard Error Envelope
Every `4xx`/`5xx` response returns a consistent JSON structure:

```json
{
  "error": {
    "code": "QUESTION_NOT_ACTIVE",
    "message": "Voting is currently closed for this question.",
    "details": {
      "active_question_id": "9f2a1c44-1122-4a9b-88a1-001122334455"
    },
    "request_id": "req_01J8Z9Y2X4K5M6N7P8Q9R0"
  }
}
```

### 1.4 Standard Status Code Mapping
- `400 Bad Request` — Malformed JSON or missing required fields.
- `401 Unauthorized` — Missing/expired presenter JWT or participant token.
- `403 Forbidden` — Authenticated user does not own the presentation/session.
- `404 Not Found` — Resource ID or join code does not exist.
- `409 Conflict` — State conflict (e.g., duplicate email, session ended, voting locked, wrong active question).
- `410 Gone` — Session exists but has permanently ended (`SESSION_ENDED`).
- `422 Unprocessable Entity` — Valid syntax but failed business rules (e.g., activating MCQ with < 2 options).
- `429 Too Many Requests` — Rate limit exceeded (includes `Retry-After` header).

### 1.5 Authentication Schemes
1. **Presenter Auth:** `Authorization: Bearer <access_token>` (or `HttpOnly; Secure; SameSite=Lax` session cookie).
2. **Participant Auth (Accountless):** Issued on `POST /api/v1/sessions/join` as both a signed/opaque `participant_token` in JSON (stored in `sessionStorage` / `localStorage` keyed by `session_id`) and/or `HttpOnly` cookie, sent on vote/state requests via `Authorization: Participant <token>` (or `X-Participant-Token: <token>`).

---

## 2. REST Endpoint Catalog

### 2.1 Auth & Users
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Create presenter account. |
| `POST` | `/api/v1/auth/login` | Public | Authenticate presenter; issue access token. |
| `POST` | `/api/v1/auth/logout` | Presenter | Revoke current token/session. |
| `GET` | `/api/v1/auth/me` | Presenter | Return current presenter profile. |

### 2.2 Presentations, Questions & Options (Authoring)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/presentations` | Presenter | List presenter's presentations (paginated: `?limit=20&cursor=...`). |
| `POST` | `/api/v1/presentations` | Presenter | Create a new presentation. |
| `GET` | `/api/v1/presentations/{presentationId}` | Presenter | Get presentation with ordered questions & options. |
| `PATCH` | `/api/v1/presentations/{presentationId}` | Presenter | Update title / description. |
| `DELETE` | `/api/v1/presentations/{presentationId}` | Presenter | Delete presentation (blocked if an active session is running). |
| `POST` | `/api/v1/presentations/{presentationId}/questions` | Presenter | Add a question (`type: "multiple_choice"`) + initial options. |
| `PATCH` | `/api/v1/questions/{questionId}` | Presenter | Update prompt, settings, or reorder position. |
| `DELETE` | `/api/v1/questions/{questionId}` | Presenter | Delete a question. |
| `PUT` | `/api/v1/presentations/{presentationId}/questions/order` | Presenter | Atomically reorder questions (`{"question_ids": [...]}`). |
| `POST` | `/api/v1/questions/{questionId}/options` | Presenter | Add an option to a multiple-choice question. |
| `PATCH` | `/api/v1/options/{optionId}` | Presenter | Update option label / `is_correct` / position. |
| `DELETE` | `/api/v1/options/{optionId}` | Presenter | Remove an option (must leave >= 2 options if question is in a live session). |

### 2.3 Live Sessions (Presenter Control)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/presentations/{presentationId}/sessions` | Presenter | Create/launch a new live session (`status: "waiting"` or `"active"`), generating `join_code`. |
| `GET` | `/api/v1/sessions/{sessionId}` | Presenter | Get full live session metadata, presentation outline, and participant count. |
| `PATCH` | `/api/v1/sessions/{sessionId}` | Presenter | Update live controls: `active_question_id`, `voting_locked`, `results_visible`, `status`. |
| `POST` | `/api/v1/sessions/{sessionId}/end` | Presenter | Transition `status` to `"ended"`, set `ended_at`, broadcast `session.ended`. |
| `GET` | `/api/v1/sessions/{sessionId}/results` | Presenter (or Participant if visible) | Authoritative snapshot of vote counts for the active (or specified `?question_id=...`) question. |

### 2.4 Participant Join & Voting (Accountless)
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/sessions/join` | Public (or existing `X-Participant-Token`) | Validate `join_code`, register/resume `participant`, return `participant_token` + current active question. |
| `GET` | `/api/v1/sessions/{sessionId}/state` | Participant | Resync current session status, `active_question`, `voting_locked`, and participant's own prior vote (if any). |
| `PUT` | `/api/v1/sessions/{sessionId}/questions/{questionId}/vote` | Participant | Cast or update vote on the active question (idempotent upsert for single-choice MCQ). |

> **Why `PUT .../questions/{questionId}/vote`?**  
> Submitting a vote for `(sessionId, questionId)` by a single participant is naturally idempotent: tapping option B twice produces the exact same resource state as tapping it once, and changing from option A to option B replaces the participant's vote cleanly. (`POST /api/v1/sessions/{sessionId}/votes` is also acceptable if treated as an idempotent upsert; `PUT` makes idempotency explicit in the HTTP contract.)

---

## 3. Key Request & Response Examples

### 3.1 Launch Live Session
`POST /api/v1/presentations/{presentationId}/sessions`
```json
// Response: 201 Created
{
  "session": {
    "id": "5b1c2d3e-4f5a-6b7c-8d9e-0f1a2b3c4d5e",
    "presentation_id": "11111111-2222-3333-4444-555555555555",
    "join_code": "K7M9P2",
    "join_url": "https://klyro.app/join/K7M9P2",
    "status": "active",
    "active_question_id": "aaaa1111-bbbb-2222-cccc-333344445555",
    "voting_locked": false,
    "results_visible": true,
    "version": 1,
    "started_at": "2026-12-24T14:00:00Z"
  }
}
```

### 3.2 Participant Join by Short Code
`POST /api/v1/sessions/join`
```json
// Request
{
  "join_code": "k7m-9p2"
}

// Response: 200 OK (or 201 Created for new participant)
{
  "participant": {
    "id": "p9999999-8888-7777-6666-555544443333",
    "session_id": "5b1c2d3e-4f5a-6b7c-8d9e-0f1a2b3c4d5e",
    "token": "ptok_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c"
  },
  "session": {
    "id": "5b1c2d3e-4f5a-6b7c-8d9e-0f1a2b3c4d5e",
    "status": "active",
    "voting_locked": false,
    "version": 4,
    "active_question": {
      "id": "aaaa1111-bbbb-2222-cccc-333344445555",
      "type": "multiple_choice",
      "prompt": "Which HTTP status means a live session has permanently ended?",
      "options": [
        { "id": "opt-1", "label": "404 Not Found", "position": 0 },
        { "id": "opt-2", "label": "410 Gone", "position": 1 },
        { "id": "opt-3", "label": "503 Service Unavailable", "position": 2 }
      ]
    },
    "my_vote_option_id": null
  }
}
```

### 3.3 Cast / Update Vote
`PUT /api/v1/sessions/{sessionId}/questions/{questionId}/vote`  
Header: `X-Participant-Token: ptok_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c`
```json
// Request
{
  "option_id": "opt-2"
}

// Response: 200 OK
{
  "vote": {
    "question_id": "aaaa1111-bbbb-2222-cccc-333344445555",
    "option_id": "opt-2",
    "updated_at": "2026-12-24T14:02:11.412Z"
  }
}
```

### 3.4 Authoritative Results Snapshot
`GET /api/v1/sessions/{sessionId}/results?question_id=aaaa1111-...`
```json
// Response: 200 OK
{
  "session_id": "5b1c2d3e-4f5a-6b7c-8d9e-0f1a2b3c4d5e",
  "question_id": "aaaa1111-bbbb-2222-cccc-333344445555",
  "version": 18,
  "total_votes": 42,
  "options": [
    { "option_id": "opt-1", "label": "404 Not Found", "count": 5, "percentage": 11.9 },
    { "option_id": "opt-2", "label": "410 Gone", "count": 34, "percentage": 81.0 },
    { "option_id": "opt-3", "label": "503 Service Unavailable", "count": 3, "percentage": 7.1 }
  ]
}
```

---

## 4. Real-Time Event Protocol

### 4.1 Transport Decision: SSE vs. WebSocket
- **Recommendation for MVP:** **Server-Sent Events (SSE)** for server -> client pushes (`GET /api/v1/sessions/{sessionId}/stream`) paired with **REST (`PUT`/`PATCH`)** for client -> server commands, **OR WebSocket** (`/ws/sessions/{sessionId}`) if bi-directional framing/presence is preferred from day 1.
  - *Why SSE + REST is attractive for MVP:* Runs over plain HTTP/1.1 & HTTP/2, natively reconnects with `Last-Event-ID`, plays nicely with corporate proxies/load balancers, and keeps auth/validation cleanly in REST handlers.
  - *Why WebSocket is often chosen:* Lower overhead for high-frequency presence heartbeats and immediate disconnect detection for accurate "connected participants" counts.
  - **Contract Independence:** Both transports carry the exact same JSON event envelope below so the frontend state machine is transport-agnostic.

### 4.2 Event Envelope
```json
{
  "event": "results.updated",
  "session_id": "5b1c2d3e-4f5a-6b7c-8d9e-0f1a2b3c4d5e",
  "version": 19,
  "sent_at": "2026-12-24T14:02:11.550Z",
  "data": { ... }
}
```

### 4.3 Event Catalog
| Event Name | Audience | Trigger | `data` Payload |
| :--- | :--- | :--- | :--- |
| `session.state_changed` | Presenter & Participants | Session started, active question changed, or voting locked/unlocked | `{ "status": "active", "voting_locked": false, "results_visible": true, "active_question": { ... } }` |
| `results.updated` | Presenter (and Participants if `results_visible`) | Coalesced vote write(s) committed to DB | `{ "question_id": "...", "total_votes": 43, "options": [ { "option_id": "...", "count": 35 } ] }` |
| `participant.count_changed` | Presenter | Periodic/debounced active connection count update | `{ "connected_count": 128 }` |
| `session.ended` | Presenter & Participants | Presenter ends session | `{ "ended_at": "2026-12-24T14:45:00Z" }` |
| `ping` | Presenter & Participants | Server heartbeat every 20 s | `{}` |

### 4.4 Reconnection & Drift Prevention
1. Every state-changing DB operation increments `sessions.version`.
2. Clients store `lastSeenVersion`.
3. If a client receives an event with `version <= lastSeenVersion`, it ignores the stale duplicate.
4. If a client reconnects (network drop) or detects a gap / stale UI, it immediately calls `GET /api/v1/sessions/{sessionId}/state` (participant) or `GET /api/v1/sessions/{sessionId}/results` (presenter) to replace local state with the authoritative DB snapshot.
