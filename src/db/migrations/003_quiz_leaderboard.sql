-- Quiz Points, Speed Bonus Window, and Live Leaderboard Support

ALTER TABLE sessions
    ADD COLUMN IF NOT EXISTS leaderboard_visible BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS question_activated_at TIMESTAMPTZ NULL;

ALTER TABLE votes
    ADD COLUMN IF NOT EXISTS points_awarded INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_votes_session_participant
    ON votes (session_id, participant_id);
