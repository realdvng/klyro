# Klyro — Git Workflow & Engineering Conventions

> **Model:** GitHub Flow (Trunk-based with short-lived branches)  
> **Default Branch:** `main` (always buildable, tested, and deployable)

---

## 1. Branching Strategy

```mermaid
gitGraph
    commit id: "docs: phase 0 design"
    branch feat/db-schema
    checkout feat/db-schema
    commit id: "feat(db): initial 7-table migration"
    commit id: "test(db): constraint tests"
    checkout main
    merge feat/db-schema id: "PR #1: schema"
    branch feat/join-and-vote-api
    checkout feat/join-and-vote-api
    commit id: "feat(api): join by short code"
    commit id: "feat(api): idempotent vote upsert"
    checkout main
    merge feat/join-and-vote-api id: "PR #2: join & vote"
```

### Branch Rules
1. **Never commit directly to `main`** once implementation begins (Phase 0 docs may land on `main` or via `docs/phase-0-design`).
2. **Short-lived feature/fix branches** (< 2–3 days of work), always branched from latest `main`:
   - `feat/<short-kebab-description>` — new capability (e.g., `feat/short-code-join`)
   - `fix/<short-kebab-description>` — bug fix (e.g., `fix/vote-upsert-race`)
   - `docs/<short-kebab-description>` — documentation/design specs (e.g., `docs/phase-0-design`)
   - `chore/<short-kebab-description>` — tooling, CI, dependency updates
   - `refactor/<short-kebab-description>` — internal restructuring without behavior change
3. **Delete branches immediately after merge** to keep the repository clean.

---

## 2. Commit Message Convention (Conventional Commits)

Format:
```text
<type>(<scope>): <imperative lowercase summary>

[optional body explaining WHY, not what]

[optional footer: Refs #123 / BREAKING CHANGE: ...]
```

### Allowed Types
- `feat` — New user-facing feature or API endpoint
- `fix` — Bug fix
- `docs` — Documentation only (specs, ERD, README, runbooks)
- `test` — Adding or fixing tests
- `refactor` — Code change that neither fixes a bug nor adds a feature
- `perf` — Performance optimization (e.g., query index, broadcast coalescing)
- `chore` — Build scripts, CI, linting, package updates

### Recommended Scopes for Klyro
- `design` (Phase 0 docs)
- `db` (migrations, schema, queries)
- `auth` (presenter login/registration, participant tokens)
- `api` (REST routes & validation)
- `realtime` (WebSocket/SSE broker & events)
- `presenter-ui` (authoring & projector view)
- `participant-ui` (mobile join & voting view)
- `ci` (GitHub Actions / pipelines)

**Examples:**
- `docs(design): add phase 0 architecture spec and vote failure trace`
- `feat(db): add partial unique index on active session join_code`
- `fix(realtime): ignore stale results.updated frames older than lastSeenVersion`

---

## 3. Pull Request (PR) & Code Review Workflow

1. **Keep PRs focused and small** (aim for < 400 lines changed excluding generated lockfiles/snapshots).
2. **Pre-PR Local Checklist:**
   - Rebase or merge latest `main` cleanly (`git fetch origin && git rebase origin/main`).
   - All unit & integration tests pass locally.
   - Linter and type-checker pass with zero errors.
   - Any schema change includes both forward migration and rollback/safety verification.
3. **PR Description Template:**
   - **What & Why:** Brief summary + link to requirement/issue (e.g., `FR-VOTE-01`).
   - **How Verified:** Exact tests/commands run and observed results.
   - **Risk / Rollback Notes:** Especially for DB migrations or real-time protocol changes.
4. **Merge Strategy:**
   - **Squash and merge** for messy work-in-progress feature branches (1 clean commit per PR on `main`), OR **Rebase/Merge** when commits are already cleanly curated.
   - Require CI status checks (`lint`, `typecheck`, `test`) and at least 1 review approval (when working with teammates) before merging into `main`.

---

## 4. Database Migration & API Compatibility Rules

- **Expand-and-Contract for Schema Changes:** Never drop or rename columns used by currently running code in a single destructive step; add new columns/constraints first, deploy code using them, then clean up old columns.
- **No Unreviewed Schema Drift:** Every change to the 7 core tables (`users`, `presentations`, `questions`, `options`, `sessions`, `participants`, `votes`) must update `docs/02-data-model-and-erd.md` in the same PR.
- **Breaking API Changes:** Never silently break `/api/v1` response shapes once clients depend on them; additive fields are safe, breaking changes require `/api/v2` or coordinated client rollout.

---

## 5. Planned Phase Roadmap (Post-Phase 0)

| Phase | Milestone | Key Deliverables |
| :--- | :--- | :--- |
| **Phase 0 (Current)** | Design (Paper Only) | One-page spec, FR/NFRs, ERD, REST/Realtime spec, sequence diagrams, vote trace, Git workflow. |
| **Phase 1** | Core Backend & DB | Migrations for 7 tables, Auth, Presentation/Question CRUD, Session lifecycle + short code, Idempotent Vote API. |
| **Phase 2** | Real-Time & UI | SSE/WS broker with coalescing, Presenter authoring + live projector chart, Mobile Join + Vote UI. |
| **Phase 3** | Hardening & Load Test | Verify 500 concurrent voters, reconnect/resync tests, rate limiting, observability. |
| **Phase 4+** | Expansion Types | Word Cloud, Rating Scale, and Q&A built on the existing `questions.type` & `settings` model. |
