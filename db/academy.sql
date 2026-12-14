CREATE TABLE IF NOT EXISTS academy_progress (
  user_id text NOT NULL,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 10),
  best_score smallint NOT NULL CHECK (best_score BETWEEN 0 AND 10),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, level)
);

CREATE TABLE IF NOT EXISTS academy_attempts (
  id uuid PRIMARY KEY,
  user_id text NOT NULL,
  level smallint NOT NULL CHECK (level BETWEEN 1 AND 10),
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'completed')),
  turns jsonb NOT NULL DEFAULT '[]'::jsonb,
  interaction_id text,
  version integer NOT NULL DEFAULT 0,
  score smallint CHECK (score BETWEEN 0 AND 10),
  feedback jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS academy_attempts_owner_created ON academy_attempts (user_id, created_at DESC);

-- Tracks AI calls and a short lease to bound concurrency and spend per user.
CREATE TABLE IF NOT EXISTS academy_ai_calls (
  id uuid PRIMARY KEY,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz NOT NULL,
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS academy_ai_calls_owner_created ON academy_ai_calls (user_id, created_at DESC);
