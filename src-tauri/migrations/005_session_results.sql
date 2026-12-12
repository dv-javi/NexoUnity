-- What the notch shows for each chat: Claude's last result, its conversation id (to continue it)
-- and the tools it was not allowed to use. Additive only.
ALTER TABLE sessions ADD COLUMN summary TEXT;
ALTER TABLE sessions ADD COLUMN agent_session_id TEXT;
ALTER TABLE sessions ADD COLUMN permission_request TEXT; -- JSON [{tool, detail}] or NULL
