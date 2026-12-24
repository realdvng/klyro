# Klyro

A real-time audience polling and live presentation platform. Presenters create presentations with questions, launch a live session with a short join code, and participants join from any phone without an account while results update live on screen.

> **Current Stage:** Phase 0 — Design (Paper Only)  
> **MVP Scope:** Multiple Choice polling (`word_cloud`, `rating`, and `qa` planned for later phases).

---

## Phase 0 Design Documentation

| Document | Description |
| :--- | :--- |
| [One-Page Spec](docs/00-one-page-spec.md) | Executive product & architecture overview, MVP vs. future scope, and Phase 0 checklist. |
| [Requirements](docs/01-requirements.md) | Functional (`FR-*`) and Non-Functional (`NFR-*`) requirements with measurable targets and future-type readiness. |
| [Data Model & ERD](docs/02-data-model-and-erd.md) | Mermaid ERD, detailed specifications for all 7 tables (`users`, `presentations`, `questions`, `options`, `sessions`, `participants`, `votes`), indexes, and join-code rules. |
| [REST & Real-Time Spec](docs/03-api-and-realtime-spec.md) | `/api/v1` REST conventions, full endpoint catalog, JSON payloads, and real-time event protocol + resync rules. |
| [Sequence Diagrams](docs/04-sequence-diagrams.md) | End-to-end Mermaid sequence diagrams for authoring, launching sessions, joining, voting, and reconnecting. |
| [Single-Vote Path & Failure Analysis](docs/05-vote-path-and-failure-analysis.md) | Complete trace of one vote from phone tap to presenter chart, detailing failure modes and mitigations at every hop. |
| [Git Workflow](docs/06-git-workflow.md) | Branching strategy, Conventional Commits, PR checklist, migration safety rules, and phase roadmap. |
