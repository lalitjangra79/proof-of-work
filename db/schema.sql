CREATE TABLE IF NOT EXISTS accounts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  github_id bigint UNIQUE NOT NULL,
  login text UNIQUE NOT NULL,
  name text NOT NULL,
  published boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS rubrics (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label text UNIQUE NOT NULL,
  pass_mark integer NOT NULL CHECK (pass_mark BETWEEN 60 AND 100),
  lint_penalty integer NOT NULL CHECK (lint_penalty BETWEEN 1 AND 20),
  security_penalty integer NOT NULL CHECK (security_penalty BETWEEN 1 AND 10)
);
CREATE TABLE IF NOT EXISTS tasks (
  slug text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  info jsonb NOT NULL,
  fixtures jsonb NOT NULL,
  fixture_hash text NOT NULL,
  rubric_id integer NOT NULL REFERENCES rubrics(id),
  PRIMARY KEY (slug, version)
);
CREATE TABLE IF NOT EXISTS submissions (
  id uuid PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES accounts(id),
  slug text NOT NULL,
  task_version integer NOT NULL,
  source text NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('paste','github')),
  source_sha text NOT NULL,
  commit_sha text,
  repo text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','passed','failed','error')),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  lease_until timestamptz,
  lease_token uuid,
  score integer CHECK (score BETWEEN 0 AND 100),
  result jsonb,
  engine_version text,
  image_id text,
  fingerprint text[],
  review text CHECK (review IN ('pending','dismissed','confirmed')),
  similar_to uuid REFERENCES submissions(id),
  similarity real,
  CHECK ((source_kind = 'github') = (commit_sha IS NOT NULL AND repo IS NOT NULL)),
  FOREIGN KEY (slug, task_version) REFERENCES tasks(slug, version)
);
CREATE INDEX IF NOT EXISTS submissions_queue ON submissions (created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS submissions_leased ON submissions (lease_until) WHERE status = 'running';
CREATE INDEX IF NOT EXISTS submissions_candidate ON submissions (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS submissions_similarity ON submissions (slug) WHERE fingerprint IS NOT NULL;
CREATE INDEX IF NOT EXISTS sessions_expiration ON sessions (expires_at);
