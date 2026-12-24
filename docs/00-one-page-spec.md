# Klyro — Phase 0 One-Page Product & Architecture Spec

> **Status:** Phase 0 (Design — Paper Only)  
> **Platform Name:** Klyro  
> **MVP Scope:** Multiple-choice live polling with short-code anonymous participation and real-time presenter results.

---

## 1. Problem & Goal

Presenters (teachers, speakers, workshop hosts) need an instant, zero-friction way to ask live questions to an audience and display aggregated results on screen in real time. Existing tools often require participant sign-ups, feel cluttered, or break under sudden classroom/conference traffic spikes.

**Klyro** lets presenters build a presentation of questions ahead of time, launch a live session with a short join code, and collect live answers from participants on any phone browser—with **no participant account required**.

---

## 2. Users & Roles

| Role | Account Required? | Core Capabilities |
| :--- | :--- | :--- |
| **Presenter** | Yes (email + password / auth) | Create/edit presentations, add/reorder questions and options, start/control live sessions, project live results. |
| **Participant** | **No** (anonymous session token) | Enter short join code on a phone, view the currently active question, submit (and optionally change) an answer, view live/post-vote feedback. |

---

## 3. Scope

### In Scope (MVP — Release 1)
1. **Presenter Accounts:** Register, log in, log out, manage own presentations.
2. **Presentation Authoring:** Create presentations; add, edit, reorder, and delete **Multiple Choice** questions with 2–10 options.
3. **Live Sessions:** Launch a live session from any presentation, generating a unique short join code (e.g., 6 characters like `K7M9P2`). One presentation can be run multiple times across different sessions without overwriting previous session results.
4. **Slide / Question Pacing:** Presenter controls which question is currently active (`waiting`, `active`, `locked`, `ended`).
5. **Accountless Participation:** Participants enter the short code (or scan a QR code encoding the join URL) and immediately receive an opaque anonymous participant identity scoped to that session.
6. **Live Results:** As votes arrive, aggregated counts and percentages update live on the presenter's screen in under 1 second (target < 500 ms end-to-end).

### Explicitly Out of Scope for MVP (Planned Later Phases)
- **Additional Question Types:** Word cloud, rating/scale, open-ended Q&A with upvoting. (The data model reserves `questions.type` and JSON configuration/payload fields so these plug in cleanly later.)
- **Participant Accounts / SSO / Gradebook Export:** Not required for MVP.
- **Co-presenters / Team Workspaces:** Single owner per presentation in MVP.
- **Rich Slide Decks / Media Embeds:** MVP focuses on question slides rather than full PowerPoint/PDF import.

---

## 4. Core Architecture (Conceptual)

```
+--------------------+          HTTPS (REST)          +----------------------+
| Presenter Browser  | -----------------------------> |                      |
| (Author + Live UI) | <----- WebSocket / SSE ------- |   Klyro API Server   |
+--------------------+       (live results push)      |  (REST + Real-Time   |
                                                      |   Session Broker)    |
+--------------------+          HTTPS (REST)          |                      |
| Participant Phone  | -----------------------------> |                      |
| (No Account)       | <----- WebSocket / SSE ------- +----------+-----------+
+--------------------+    (active question change)               |
                                                                 v
                                                      +----------------------+
                                                      | Relational Database  |
                                                      | (users, decks, q/o,  |
                                                      |  sessions, votes)    |
                                                      +----------------------+
```

- **Stateless REST API (`/api/v1`)** handles authoring, session lifecycle, joining, and vote submission.
- **Real-Time Push Channel (WebSocket or SSE)** pushes question transitions to participants and aggregated vote counts to the presenter.
- **Relational Database (PostgreSQL-compatible)** serves as the source of truth, enforcing uniqueness constraints so one anonymous participant cannot stuff the ballot box on a single question.

---

## 5. Core Data Model Summary

1. **`users`** — Registered presenters.
2. **`presentations`** — Reusable question decks owned by a user.
3. **`questions`** — Ordered prompts inside a presentation (`type = 'multiple_choice'` in MVP).
4. **`options`** — Ordered answer choices belonging to a question.
5. **`sessions`** — One live run of a presentation, identified by a short `join_code` and lifecycle state.
6. **`participants`** — Anonymous attendees scoped to a single `session`, identified by a server-issued opaque token.
7. **`votes`** — A participant's selected option(s) for a question within a session.

---

## 6. Key MVP Flows

1. **Author:** Presenter creates presentation → adds multiple-choice questions → adds options.
2. **Launch:** Presenter clicks **Start Live Session** → server creates a `session` with a unique 6-character code → presenter projects join code & QR.
3. **Join:** Participant opens join page → submits code → receives an HttpOnly/local anonymous session token and sees either the lobby or the active question.
4. **Vote & Live Update:** Participant taps an option → `POST /api/v1/sessions/{sessionId}/votes` writes/updates `votes` → server computes/updates option counts → broadcasts `results.updated` over the live channel → presenter chart animates immediately.

---

## 7. Phase 0 Exit Criteria

- [x] Functional & non-functional requirements agreed ([01-requirements.md](01-requirements.md))
- [x] 7-entity ERD & schema constraints verified ([02-data-model-and-erd.md](02-data-model-and-erd.md))
- [x] REST conventions & real-time event payloads defined ([03-api-and-realtime-spec.md](03-api-and-realtime-spec.md))
- [x] End-to-end sequence diagrams reviewed ([04-sequence-diagrams.md](04-sequence-diagrams.md))
- [x] Single-vote path & failure modes traced ([05-vote-path-and-failure-analysis.md](05-vote-path-and-failure-analysis.md))
- [x] Git workflow & branch/commit rules adopted ([06-git-workflow.md](06-git-workflow.md))
