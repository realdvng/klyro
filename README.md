# Klyro

A real-time audience polling and live presentation platform. Presenters create presentations with questions, launch a live session with a short join code, and participants join from any phone without an account while results update live on screen.

> **Current Stage:** Phase 1 — Core API (1 Presenter)  
> **MVP Scope:** Presenter Auth + Presentations, Questions & Multiple-Choice Options CRUD (`word_cloud`, `rating`, and `qa` planned for later phases).

---

## Quick Start (One Command)

Start PostgreSQL 16 and the Klyro Core API (migrations run automatically on startup):

```bash
cp .env.example .env   # optional; sensible dev defaults are baked into docker-compose.yml
docker compose up --build
```

Verify health:

```bash
curl http://localhost:4100/health
```

> **Note on Ports:** Docker Compose defaults to host port `4100` (`HOST_PORT`) for the API and `5436` (`POSTGRES_PORT`) for PostgreSQL to avoid colliding with common local services on `3000`/`5432`. Override them in `.env` if needed.

---

## Local Development & Tests

```bash
npm install
npm run typecheck
npm run build
npm run test:unit           # Vitest unit tests (validation & business rules)
npm run test:integration    # Testcontainers (real Postgres 16) + Supertest API & migration tests
npm test                    # Run all unit + integration tests
```

---

## Documentation

### Phase 0 — Design (Paper Only)
| Document | Description |
| :--- | :--- |
| [One-Page Spec](docs/00-one-page-spec.md) | Executive product & architecture overview, MVP vs. future scope, and Phase 0 checklist. |
| [Requirements](docs/01-requirements.md) | Functional (`FR-*`) and Non-Functional (`NFR-*`) requirements with measurable targets and future-type readiness. |
| [Data Model & ERD](docs/02-data-model-and-erd.md) | Mermaid ERD, detailed specifications for all 7 tables, indexes, and join-code rules. |
| [REST & Real-Time Spec](docs/03-api-and-realtime-spec.md) | `/api/v1` REST conventions, full endpoint catalog, JSON payloads, and real-time event protocol + resync rules. |
| [Sequence Diagrams](docs/04-sequence-diagrams.md) | End-to-end Mermaid sequence diagrams for authoring, launching sessions, joining, voting, and reconnecting. |
| [Single-Vote Path & Failure Analysis](docs/05-vote-path-and-failure-analysis.md) | Complete trace of one vote from phone tap to presenter chart, detailing failure modes and mitigations at every hop. |
| [Git Workflow](docs/06-git-workflow.md) | Branching strategy, Conventional Commits, PR checklist, migration safety rules, and phase roadmap. |

### Phase 1 — Core API
| Document | Description |
| :--- | :--- |
| [Phase 1 Architecture & Study Guide](docs/07-phase-1-architecture-and-study.md) | Modular monolith layers, HTTP status codes, Argon2id vs. bcrypt, JWT + revocation, authorization, joins, transactions, and config validation. |
| [EXPLAIN ANALYZE Report](docs/08-explain-analyze-report.md) | Captured PostgreSQL query plans and index analysis for Klyro's core Phase 1 queries. |
