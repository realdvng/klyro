# Klyro — Phase 1 Architecture & Study Guide

> **Scope:** Modular Monolith Core API (1 Presenter) — Auth, Presentations, Questions & Options, Validation, Migrations, Docker Compose, and Testing.

---

## 1. Layered Architecture (Modular Monolith)

Klyro is structured as a **modular monolith**: one deployable Express + PostgreSQL process organized internally into isolated domain modules (`auth`, `presentations`, `questions`) plus thin shared infrastructure (`config`, `db`, `shared`).

```text
src/
├── config/env.ts              # Fail-fast Zod environment validation
├── db/
│   ├── pool.ts                # PostgreSQL Pool + explicit withTransaction()
│   ├── migrator.ts            # Checksum-verified SQL migration runner
│   └── migrations/            # Ordered SQL schema files (001_...)
├── shared/
│   ├── errors.ts              # Typed AppError hierarchy -> HTTP status + error code
│   └── http.ts                # requestId, Zod validateRequest, errorHandler
├── modules/
│   ├── auth/                  # Register, Login, Logout (revocation), Me, JWT guard
│   ├── presentations/         # Deck CRUD + nested detail join
│   └── questions/             # Question & Option CRUD + transactional reorder
├── app.ts                     # Express composition root (wires modules)
└── server.ts                  # Bootstraps config, migrations, HTTP server & graceful shutdown
```

### Layer Responsibilities
1. **Routes (`*.routes.ts`)**: Declare HTTP endpoints, attach `requireAuth` and `validateRequest(...)` middleware, and delegate to controllers. Zero business logic or SQL.
2. **Controllers (`*.routes.ts`)**: Thin HTTP adapters—extract `req.authUser`, route params, query, and validated body; invoke the service; map return values to HTTP status codes (`200`, `201`, `204`).
3. **Services (`*.service.ts`)**: Enforce business rules (e.g., Phase 1 supports `multiple_choice` only, 2–10 options per MCQ, ownership authorization `owner_id === userId`) and orchestrate database transactions via `withTransaction()`.
4. **Repositories (`*.repository.ts`)**: Pure data-access layer containing parameterized SQL (`$1, $2...`), joins, and row-to-TypeScript mapping. Zero HTTP awareness.

---

## 2. Study Topics Applied in Phase 1

### 2.1 HTTP Status Codes Used
| Status | Constant / Error | When Klyro Returns It |
| :--- | :--- | :--- |
| `200 OK` | — | Successful `GET`, `PATCH`, `PUT`, or `POST /auth/login`. |
| `201 Created` | — | Resource created (`POST /auth/register`, `/presentations`, `/questions`, `/options`). |
| `204 No Content` | — | Successful `DELETE` or `POST /auth/logout` (empty body). |
| `400 Bad Request` | `VALIDATION_ERROR` / `BAD_REQUEST` | Zod schema validation failure, invalid UUID param, or malformed JSON. |
| `401 Unauthorized` | `UNAUTHORIZED` / `INVALID_CREDENTIALS` / `TOKEN_REVOKED` | Missing/expired/revoked Bearer JWT or wrong email/password. |
| `403 Forbidden` | `FORBIDDEN` | Valid authenticated user attempting to read or mutate another user's resource. |
| `404 Not Found` | `NOT_FOUND` | Unknown route or non-existent resource UUID. |
| `409 Conflict` | `EMAIL_ALREADY_EXISTS` | Registering with an email already present in `users` (`CITEXT UNIQUE`). |
| `422 Unprocessable Entity` | `UNPROCESSABLE_ENTITY` | Syntactically valid request violating domain rules (e.g., unsupported question type in Phase 1, deleting option below 2 minimum, duplicate IDs in reorder). |
| `500 Internal Server Error` | `INTERNAL_ERROR` | Unexpected bug (logged internally with `request_id`; generic message returned to client). |

### 2.2 Password Hashing: Argon2id vs. bcrypt
- **Choice:** **Argon2id** (`argon2` npm package, `type: argon2.argon2id`).
- **Why Argon2id over bcrypt:**
  - Winner of the Password Hashing Competition and recommended by OWASP.
  - **Memory-hard** (default 64 MiB in `argon2`), resisting GPU/ASIC brute-force attacks far better than bcrypt (which uses only ~4 KiB).
  - No 72-byte password truncation pitfall (bcrypt silently ignores characters past byte 72).
- **Timing Attack Prevention on Login:** When an email is not found in `users`, `AuthService.login` still runs `argon2.verify(DUMMY_ARGON2_HASH, input.password)` so invalid-email and invalid-password responses take comparable CPU time.

### 2.3 Sessions vs. JWT (and Klyro's Hybrid Approach)
| Aspect | Server-Side Sessions (Cookie + DB/Redis) | Pure Stateless JWT | Klyro Phase 1 (JWT + `revoked_tokens`) |
| :--- | :--- | :--- | :--- |
| **Revocation on Logout** | Immediate (`DELETE` session row) | Impossible until `exp` expires | Immediate (`INSERT` `jti` into `revoked_tokens`) |
| **DB Lookup per Request** | Required on every request | Zero | Lightweight primary-key `EXISTS(jti)` lookup |
| **Scale / Future** | Needs shared store across nodes | Trivially stateless | Can keep `revoked_tokens` small via periodic cleanup of `expires_at < now()` |

- Every signed `HS256` JWT includes `sub` (user ID), `email`, `jti` (unique UUID per token), `iat`, and `exp`.
- `POST /api/v1/auth/logout` records `jti` in `revoked_tokens` so logged-out tokens are immediately rejected with `401 TOKEN_REVOKED`.

### 2.4 Authorisation (Preventing IDOR)
- Authentication (`requireAuth`) proves *who* the caller is (`req.authUser.id`).
- Authorisation proves *what* they may touch:
  - `PresentationsService` checks `presentation.owner_id === userId`.
  - `QuestionsService` joins `questions -> presentations` and `options -> questions -> presentations` to verify `owner_id === userId` before reading or mutating any child entity.
  - Unauthorized attempts return `403 FORBIDDEN` without mutating state.

### 2.5 Relational Integrity: Joins, Foreign Keys, Indexes & Transactions
- **Case-insensitive Email Uniqueness:** `users.email` uses PostgreSQL `CITEXT UNIQUE`, preventing `Alice@x.com` and `alice@x.com` from creating duplicate accounts.
- **Foreign Keys & Cascades:**
  - `presentations.owner_id -> users(id) ON DELETE CASCADE`
  - `questions.presentation_id -> presentations(id) ON DELETE CASCADE`
  - `options.question_id -> questions(id) ON DELETE CASCADE`
  - Deleting a presentation atomically cleans up all child questions and options.
- **SQL Joins:**
  - `PresentationsRepository.listByOwner` uses `LEFT JOIN questions` + `GROUP BY p.id` to return `question_count` alongside pagination.
  - `PresentationsRepository.findDetailById` uses `LEFT JOIN questions` + `LEFT JOIN options` to load the full deck tree in a single round trip.
- **Transactions & `DEFERRABLE` Constraints:**
  - Multi-step mutations (`createQuestion` inserting 1 question + 2..10 options, `deleteQuestionAndCompact`, `deleteOptionAndCompact`, `reorderQuestions`) run inside `withTransaction` (`BEGIN ... COMMIT` with automatic `ROLLBACK` on error).
  - `uq_questions_presentation_position` and `uq_options_question_position` are declared `DEFERRABLE INITIALLY DEFERRED`, allowing `PUT /presentations/:id/questions/order` to update positions `(0, 1) -> (1, 0)` cleanly inside a transaction without failing on intermediate duplicate positions.

### 2.6 Environment Configuration
- `src/config/env.ts` validates `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET` (minimum 32 chars), `JWT_EXPIRES_IN`, and `PG_POOL_MAX` via Zod at startup (`loadConfig()`). Missing or invalid settings crash immediately with clear diagnostics rather than failing unpredictably at runtime.
