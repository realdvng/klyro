# Klyro — Entity-Relationship Modeling & Data Model

> **Core Entities:** `users`, `presentations`, `questions`, `options`, `sessions`, `participants`, `votes`  
> **Target Engine:** PostgreSQL 15+ (portable standard SQL with UUIDs & JSONB).

---

## 1. Conceptual Overview & Key Design Decisions

1. **Separating `presentations` from `sessions`:**
   - A `presentation` is the reusable template/deck authored by a presenter (`user`).
   - A `session` is **one live run** of that presentation, with its own short `join_code`, active question pointer, start/end timestamps, `participants`, and `votes`.
   - *Why:* A teacher can run "Lecture 1 Quiz" in Section A on Monday and Section B on Tuesday without mixing or deleting Section A's results.
2. **Accountless `participants`:**
   - Participants never exist in `users`. Instead, joining a `session` creates a `participants` row tied exclusively to that `session_id`, authenticated via a server-generated cryptographically random token (`token_hash`).
3. **Referential Integrity Across `votes`:**
   - `votes` links `session_id`, `question_id`, `participant_id`, and (for multiple choice) `option_id`.
   - Storing `session_id` and `question_id` directly on `votes` allows fast `GROUP BY option_id` aggregation per `(session_id, question_id)` and enforces a single-vote uniqueness constraint without expensive joins.
4. **MVP vs. Future Question Types:**
   - `questions.type` defaults to `'multiple_choice'`, with `settings JSONB` for type-specific options.
   - `votes.option_id` is nullable at the schema level (enforced as `NOT NULL` by application validation and/or check rule when `question.type = 'multiple_choice'`), while `votes.payload JSONB` is reserved for future types (`word_cloud`, `rating`, `qa`).
5. **Editing Safety While a Session Is Live:**
   - MVP Rule: Presentations can be edited anytime, *or* if a session is live, adding/deleting options on the currently active question is blocked (or snapshots are introduced in Phase 2). For MVP, blocking structural deletion of an `option` or `question` while referenced by an `active` session (or cascading cleanly on draft decks) prevents orphan votes.

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ presentations : "owns"
    users ||--o{ sessions : "hosts"
    presentations ||--o{ questions : "contains"
    presentations ||--o{ sessions : "is run in"
    questions ||--o{ options : "has"
    questions ||--o{ sessions : "currently active in"
    sessions ||--o{ participants : "admits"
    sessions ||--o{ votes : "collects"
    questions ||--o{ votes : "receives"
    options ||--o{ votes : "selected in"
    participants ||--o{ votes : "casts"

    users {
        uuid id PK
        citext email UK
        text password_hash
        text display_name
        timestamptz created_at
        timestamptz updated_at
    }

    presentations {
        uuid id PK
        uuid owner_id FK
        text title
        text description
        timestamptz created_at
        timestamptz updated_at
    }

    questions {
        uuid id PK
        uuid presentation_id FK
        text type
        text prompt
        integer position
        jsonb settings
        timestamptz created_at
        timestamptz updated_at
    }

    options {
        uuid id PK
        uuid question_id FK
        text label
        integer position
        boolean is_correct
        timestamptz created_at
    }

    sessions {
        uuid id PK
        uuid presentation_id FK
        uuid host_user_id FK
        uuid active_question_id FK
        varchar join_code
        text status
        boolean voting_locked
        boolean results_visible
        bigint version
        timestamptz started_at
        timestamptz ended_at
        timestamptz created_at
    }

    participants {
        uuid id PK
        uuid session_id FK
        text token_hash UK
        text nickname
        timestamptz joined_at
        timestamptz last_seen_at
    }

    votes {
        uuid id PK
        uuid session_id FK
        uuid question_id FK
        uuid participant_id FK
        uuid option_id FK
        jsonb payload
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 3. Detailed Table Specifications

### 3.1 `users`
Registered presenters who author presentations and host live sessions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Immutable user identifier. |
| `email` | `CITEXT` (or `TEXT` lowercased) | `NOT NULL, UNIQUE` | Login email, case-insensitive unique. |
| `password_hash` | `TEXT` | `NOT NULL` | Argon2id or bcrypt hash. |
| `display_name` | `VARCHAR(100)` | `NOT NULL` | Name shown to presenter (and optionally lobby). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Last update timestamp. |

---

### 3.2 `presentations`
Reusable deck of questions owned by a presenter.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Presentation identifier. |
| `owner_id` | `UUID` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Presenter who owns this deck. |
| `title` | `VARCHAR(200)` | `NOT NULL` | Presentation title. |
| `description` | `TEXT` | `NULL` | Optional notes/subtitle. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Last update timestamp. |

**Indexes:**
- `idx_presentations_owner_updated ON presentations (owner_id, updated_at DESC)` — fast dashboard listing.

---

### 3.3 `questions`
Ordered questions belonging to a presentation.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Question identifier. |
| `presentation_id` | `UUID` | `NOT NULL, FK -> presentations(id) ON DELETE CASCADE` | Parent presentation. |
| `type` | `VARCHAR(32)` | `NOT NULL, DEFAULT 'multiple_choice'` | `CHECK (type IN ('multiple_choice', 'word_cloud', 'rating', 'qa'))` (API restricts to `'multiple_choice'` in MVP). |
| `prompt` | `VARCHAR(500)` | `NOT NULL` | Question text shown to audience. |
| `position` | `INTEGER` | `NOT NULL, CHECK (position >= 0)` | 0-based or 1-based slide order inside deck. |
| `settings` | `JSONB` | `NOT NULL, DEFAULT '{}'::jsonb` | Type-specific config (e.g. `{"allow_vote_change": true}`). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Last update timestamp. |

**Constraints & Indexes:**
- `uq_questions_presentation_position UNIQUE (presentation_id, position) DEFERRABLE INITIALLY DEFERRED` — allows clean reordering inside a transaction without transient collisions.
- `idx_questions_presentation ON questions (presentation_id, position)`

---

### 3.4 `options`
Answer choices for `multiple_choice` questions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Option identifier. |
| `question_id` | `UUID` | `NOT NULL, FK -> questions(id) ON DELETE CASCADE` | Parent question. |
| `label` | `VARCHAR(200)` | `NOT NULL` | Display text of the choice. |
| `position` | `INTEGER` | `NOT NULL, CHECK (position >= 0)` | Display order (A, B, C...). |
| `is_correct` | `BOOLEAN` | `NOT NULL, DEFAULT false` | Optional quiz-mode correctness marker (default `false` for opinion polls). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Creation timestamp. |

**Constraints & Indexes:**
- `uq_options_question_position UNIQUE (question_id, position) DEFERRABLE INITIALLY DEFERRED`
- `idx_options_question ON options (question_id, position)`

---

### 3.5 `sessions`
One live run of a presentation, with a short join code and lifecycle state.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Session identifier. |
| `presentation_id` | `UUID` | `NOT NULL, FK -> presentations(id) ON DELETE RESTRICT` | Presentation being run (`RESTRICT` preserves historical session data; archive/soft-delete or explicit cascade if deleting a deck). |
| `host_user_id` | `UUID` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Denormalized host reference for fast auth checks. |
| `active_question_id` | `UUID` | `NULL, FK -> questions(id) ON DELETE SET NULL` | Currently displayed question (`NULL` in waiting lobby). |
| `join_code` | `VARCHAR(8)` | `NOT NULL` | Short uppercase code (e.g., 6 chars like `K7M9P2`). |
| `status` | `VARCHAR(16)` | `NOT NULL, DEFAULT 'waiting'` | `CHECK (status IN ('waiting', 'active', 'ended'))`. |
| `voting_locked` | `BOOLEAN` | `NOT NULL, DEFAULT false` | When `true`, presenter froze voting on `active_question_id`. |
| `results_visible` | `BOOLEAN` | `NOT NULL, DEFAULT true` | Controls whether live bars are visible on projection view. |
| `version` | `BIGINT` | `NOT NULL, DEFAULT 1` | Monotonic state/results sequence version incremented on state changes / broadcasts for client resync detection. |
| `started_at` | `TIMESTAMPTZ` | `NULL` | Timestamp when session transitioned to `active`. |
| `ended_at` | `TIMESTAMPTZ` | `NULL` | Timestamp when session transitioned to `ended`. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Creation timestamp. |

**Critical Unique Constraint (Partial Index):**
- `uq_sessions_active_join_code UNIQUE (join_code) WHERE status IN ('waiting', 'active')`
  - *Why partial?* Join codes only need to be unique among **currently live** (`waiting` or `active`) sessions! Once a session ends (`status = 'ended'`), its short code is freed for future reuse, avoiding exhaustion of short codes while preserving past session history.

---

### 3.6 `participants`
Anonymous attendees scoped to a single live session.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Internal participant identifier. |
| `session_id` | `UUID` | `NOT NULL, FK -> sessions(id) ON DELETE CASCADE` | Live session they joined. |
| `token_hash` | `CHAR(64)` | `NOT NULL, UNIQUE` | SHA-256 hex digest of the raw 256-bit participant bearer/cookie token (never store raw secret token in DB). |
| `nickname` | `VARCHAR(40)` | `NULL` | Optional display name (unused or optional in MVP). |
| `joined_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | First join time. |
| `last_seen_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Updated periodically on heartbeat/vote. |

**Indexes:**
- `idx_participants_session ON participants (session_id)`

---

### 3.7 `votes`
Individual vote records submitted by participants in a session.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PK, DEFAULT gen_random_uuid()` | Vote identifier. |
| `session_id` | `UUID` | `NOT NULL, FK -> sessions(id) ON DELETE CASCADE` | Session in which the vote was cast. |
| `question_id` | `UUID` | `NOT NULL, FK -> questions(id) ON DELETE CASCADE` | Question being answered. |
| `participant_id` | `UUID` | `NOT NULL, FK -> participants(id) ON DELETE CASCADE` | Voter inside the session. |
| `option_id` | `UUID` | `NULL, FK -> options(id) ON DELETE CASCADE` | Selected option (required for `multiple_choice`). |
| `payload` | `JSONB` | `NULL` | Reserved for `word_cloud`, `rating`, etc. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | First cast timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT now()` | Updated if voter changes selection. |

**Constraints & Indexes:**
- `uq_votes_single_choice UNIQUE (session_id, question_id, participant_id)`
  - *Note on MVP vs. multi-select:* For MVP single-answer multiple choice, one row per `(session_id, question_id, participant_id)` guarantees at most one vote per participant per question even under concurrent double-taps (`INSERT ... ON CONFLICT (session_id, question_id, participant_id) DO UPDATE SET option_id = EXCLUDED.option_id, updated_at = now()`).
  - *Future multi-select note:* If multi-select MCQ or multi-word Word Cloud is added later, this constraint can be migrated to a partial unique index `WHERE ...` or `(session_id, question_id, participant_id, option_id)` based on `question.settings`.
- `idx_votes_aggregation ON votes (session_id, question_id, option_id)` — covering index enabling fast `SELECT option_id, COUNT(*) FROM votes WHERE session_id = $1 AND question_id = $2 GROUP BY option_id`.

---

## 4. Join Code Specification

- **Length:** 6 characters (MVP).
- **Alphabet (30 characters):** `23456789ABCDEFGHJKMNPQRSTUVWXYZ`
  - Excludes `0`, `O`, `1`, `I`, `L` to prevent audience typos when reading off a projector.
- **Keyspace:** $30^6 = 729{,}000{,}000$ possible codes.
- **Generation Algorithm:**
  1. Generate 6 random characters via CSPRNG (`crypto.randomInt`).
  2. Attempt `INSERT INTO sessions ...`; if unique constraint `uq_sessions_active_join_code` collides, retry up to 5 times.
- **Normalization:** Trim whitespace, strip hyphens/spaces (`K7M-9P2` -> `K7M9P2`), and uppercase before querying.

---

## 5. Aggregate Results Query Pattern (MVP)

Rather than maintaining fragile denormalized counter columns directly on `options` (which can drift when votes are changed via upsert or deleted), MVP computes authoritative aggregates directly via indexed SQL:

```sql
SELECT
    o.id AS option_id,
    o.label,
    o.position,
    COUNT(v.id)::int AS vote_count
FROM options o
LEFT JOIN votes v
    ON v.option_id = o.id
   AND v.session_id = $1
   AND v.question_id = $2
WHERE o.question_id = $2
GROUP BY o.id, o.label, o.position
ORDER BY o.position ASC;
```

- **Why this scales cleanly to 500+ concurrent voters:** With `idx_votes_aggregation (session_id, question_id, option_id)`, scanning 500 rows for a single `(session_id, question_id)` takes < 1 ms in PostgreSQL, and coalescing broadcasts every 150 ms means at most ~6–7 aggregate queries/sec per active session under peak load.
