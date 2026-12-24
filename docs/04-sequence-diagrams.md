# Klyro — Sequence Diagrams

This document illustrates the core runtime interactions across Presenter Browser, Participant Phone, API Server, Real-Time Broker, and Database.

---

## 1. Presenter Authoring Flow

Presenter creates an account/logs in, creates a presentation, and adds a multiple-choice question with options.

```mermaid
sequenceDiagram
    autonumber
    actor P as Presenter
    participant PUI as Presenter Browser
    participant API as Klyro API Server
    participant DB as PostgreSQL

    P->>PUI: Fill presentation title & submit
    PUI->>API: POST /api/v1/presentations (JWT)
    API->>API: Verify JWT -> user_id
    API->>DB: INSERT INTO presentations (owner_id, title)
    DB-->>API: presentation row
    API-->>PUI: 201 Created { presentation }

    P->>PUI: Add Multiple Choice question + 3 options
    PUI->>API: POST /api/v1/presentations/{id}/questions
    API->>DB: BEGIN TRANSACTION
    API->>DB: Verify ownership of presentation
    API->>DB: INSERT INTO questions (type='multiple_choice', prompt, position)
    API->>DB: INSERT INTO options (question_id, label, position) x3
    API->>DB: COMMIT
    DB-->>API: question + options
    API-->>PUI: 201 Created { question, options }
```

---

## 2. Launching a Live Session & Opening the Projector View

```mermaid
sequenceDiagram
    autonumber
    actor P as Presenter
    participant PUI as Presenter Browser
    participant API as Klyro API Server
    participant RT as Realtime Broker
    participant DB as PostgreSQL

    P->>PUI: Click "Start Live Session"
    PUI->>API: POST /api/v1/presentations/{id}/sessions
    API->>DB: Verify presentation has >= 1 valid question
    loop Retry up to 5x on join_code collision
        API->>API: Generate 6-char unambiguous join_code
        API->>DB: INSERT INTO sessions (status='active', active_question_id, join_code, version=1)
    end
    DB-->>API: session row
    API-->>PUI: 201 Created { session, join_code, join_url }

    PUI->>RT: Subscribe to session:{sessionId} (WS/SSE + Presenter JWT)
    RT-->>PUI: Connected (subscribed)
    PUI->>API: GET /api/v1/sessions/{sessionId}/results
    API->>DB: Query initial option counts (all 0)
    DB-->>API: initial counts + version=1
    API-->>PUI: 200 OK { results }
    PUI-->>P: Display Join Code + QR + Live Chart
```

---

## 3. Accountless Participant Join Flow

A participant enters the short code on their phone without creating an account.

```mermaid
sequenceDiagram
    autonumber
    actor U as Participant
    participant Phone as Participant Phone
    participant API as Klyro API Server
    participant RT as Realtime Broker
    participant DB as PostgreSQL

    U->>Phone: Open klyro.app & type code "k7m 9p2"
    Phone->>API: POST /api/v1/sessions/join { join_code: "k7m 9p2" }
    API->>API: Normalize code -> "K7M9P2"
    API->>DB: SELECT * FROM sessions WHERE join_code='K7M9P2' AND status IN ('waiting','active')
    alt Code not found or ended
        DB-->>API: 0 rows (or ended)
        API-->>Phone: 404 / 410 { error: SESSION_NOT_FOUND | SESSION_ENDED }
        Phone-->>U: Show friendly "Check code or session ended"
    else Live session found
        API->>API: Generate 256-bit random token & SHA-256 token_hash
        API->>DB: INSERT INTO participants (session_id, token_hash)
        API->>DB: SELECT active_question + ordered options
        DB-->>API: participant + active_question
        API-->>Phone: 201 Created { participant.token, session, active_question }
        Phone->>Phone: Save token in storage keyed by session_id
        Phone->>RT: Subscribe to session:{sessionId} (participant token)
        RT-->>Phone: Connected
        Phone-->>U: Render active question & tappable options
    end
```

---

## 4. Advancing Questions, Voting & Live Results Update

```mermaid
sequenceDiagram
    autonumber
    actor P as Presenter
    participant PUI as Presenter Browser
    participant API as Klyro API Server
    participant DB as PostgreSQL
    participant RT as Realtime Broker
    participant Phone as Participant Phone
    actor U as Participant

    P->>PUI: Click "Next Question" (Q2)
    PUI->>API: PATCH /api/v1/sessions/{id} { active_question_id: Q2 }
    API->>DB: UPDATE sessions SET active_question_id=Q2, voting_locked=false, version=version+1
    DB-->>API: updated session (version=5)
    API->>RT: Publish session.state_changed (version=5, active_question=Q2)
    RT-->>Phone: Push session.state_changed
    RT-->>PUI: Push session.state_changed
    Phone-->>U: Screen switches immediately to Q2

    U->>Phone: Tap Option B
    Phone->>API: PUT /api/v1/sessions/{id}/questions/Q2/vote { option_id: B }
    API->>DB: Validate participant + active Q2 + unlocked + option belongs to Q2
    API->>DB: INSERT INTO votes (...) ON CONFLICT (session_id, question_id, participant_id) DO UPDATE SET option_id=B
    API->>DB: SELECT nextval('results_version_seq') AS version
    API->>DB: SELECT option_id, COUNT(*) FROM votes WHERE session_id=? AND question_id=Q2 GROUP BY option_id
    DB-->>API: committed counts + monotonic version
    API-->>Phone: 200 OK { vote }
    API->>RT: Publish results.updated (version, counts)
    RT-->>PUI: Push results.updated (version, counts)
    PUI-->>P: Bar chart animates Option B +1
```

---

## 5. Network Drop & Reconnect Resync

```mermaid
sequenceDiagram
    autonumber
    participant PUI as Presenter Browser
    participant RT as Realtime Broker
    participant API as Klyro API Server
    participant DB as PostgreSQL

    Note over PUI,RT: Brief Wi-Fi drop on presenter laptop
    PUI--xRT: WebSocket/SSE disconnected (lastSeenVersion=12)
    Note over API,DB: 8 votes arrive while presenter is offline (version -> 20)
    PUI->>RT: Reconnect with exponential backoff (500ms, 1s, 2s)
    RT-->>PUI: Reconnected
    PUI->>API: GET /api/v1/sessions/{id}/results
    API->>DB: Read authoritative counts & current version (20)
    DB-->>API: counts + version=20
    API-->>PUI: 200 OK { version: 20, options: [...] }
    PUI->>PUI: Replace stale state (12 -> 20) and re-render chart
```
