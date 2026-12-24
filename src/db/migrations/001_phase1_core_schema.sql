-- Phase 1 Core Schema: users, revoked_tokens, presentations, questions, options
-- Aligned with docs/02-data-model-and-erd.md

CREATE EXTENSION IF NOT EXISTS citext;

-- 1. Users (Presenters)
CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         CITEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name  VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Revoked JWTs (supports stateful logout while preserving stateless JWT verification)
CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti        UUID PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires
    ON revoked_tokens (expires_at);

-- 3. Presentations (Reusable Question Decks)
CREATE TABLE IF NOT EXISTS presentations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       VARCHAR(200) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_presentations_owner_updated
    ON presentations (owner_id, updated_at DESC);

-- 4. Questions (Ordered prompts inside a presentation)
CREATE TABLE IF NOT EXISTS questions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    presentation_id UUID NOT NULL REFERENCES presentations(id) ON DELETE CASCADE,
    type            VARCHAR(32) NOT NULL DEFAULT 'multiple_choice'
                        CHECK (type IN ('multiple_choice', 'word_cloud', 'rating', 'qa')),
    prompt          VARCHAR(500) NOT NULL,
    position        INTEGER NOT NULL CHECK (position >= 0),
    settings        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_questions_presentation_position
        UNIQUE (presentation_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_questions_presentation
    ON questions (presentation_id, position);

-- 5. Options (Ordered answer choices for multiple_choice questions)
CREATE TABLE IF NOT EXISTS options (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    label       VARCHAR(200) NOT NULL,
    position    INTEGER NOT NULL CHECK (position >= 0),
    is_correct  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_options_question_position
        UNIQUE (question_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_options_question
    ON options (question_id, position);
