-- Phase 2 Live Sessions, Accountless Participants, and Votes
-- Aligned with docs/02-data-model-and-erd.md

CREATE SEQUENCE IF NOT EXISTS results_version_seq START 1;

-- 1. Live Sessions (one live run of a presentation, with a short join code)
CREATE TABLE IF NOT EXISTS sessions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    presentation_id    UUID NOT NULL REFERENCES presentations(id) ON DELETE RESTRICT,
    host_user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    active_question_id UUID NULL REFERENCES questions(id) ON DELETE SET NULL,
    join_code          VARCHAR(8) NOT NULL,
    status             VARCHAR(16) NOT NULL DEFAULT 'waiting'
                           CHECK (status IN ('waiting', 'active', 'ended')),
    voting_locked      BOOLEAN NOT NULL DEFAULT false,
    results_visible    BOOLEAN NOT NULL DEFAULT true,
    version            BIGINT NOT NULL DEFAULT 1,
    started_at         TIMESTAMPTZ NULL,
    ended_at           TIMESTAMPTZ NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Join codes only need to be unique among currently live (waiting/active) sessions
CREATE UNIQUE INDEX IF NOT EXISTS uq_sessions_active_join_code
    ON sessions (join_code)
    WHERE status IN ('waiting', 'active');

CREATE INDEX IF NOT EXISTS idx_sessions_host_created
    ON sessions (host_user_id, created_at DESC);

-- 2. Accountless Participants scoped to a single live session
CREATE TABLE IF NOT EXISTS participants (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id   UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    token_hash   CHAR(64) NOT NULL UNIQUE,
    nickname     VARCHAR(40) NULL,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_participants_session
    ON participants (session_id);

-- 3. Votes (one vote per participant per question in a session for MVP MCQ)
CREATE TABLE IF NOT EXISTS votes (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id     UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    question_id    UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    option_id      UUID NULL REFERENCES options(id) ON DELETE CASCADE,
    payload        JSONB NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_votes_single_choice UNIQUE (session_id, question_id, participant_id)
);

CREATE INDEX IF NOT EXISTS idx_votes_aggregation
    ON votes (session_id, question_id, option_id);
