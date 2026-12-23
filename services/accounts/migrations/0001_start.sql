-- One database for every app. Tables named accounts_* hold the login, which all apps share.
-- games_data holds what each game keeps for a player, at the path game / user_id / name.

CREATE TABLE accounts_users (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX accounts_users_created ON accounts_users (created);

CREATE TABLE accounts_passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts_users (id) ON DELETE CASCADE,
  -- The public half. The private half never leaves the player's device or password manager.
  public_key BLOB NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT NOT NULL,
  label TEXT NOT NULL,
  created INTEGER NOT NULL,
  used INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX accounts_passkeys_user ON accounts_passkeys (user_id);

-- Only the hash of the cookie is kept, so a copy of this table signs nobody in.
CREATE TABLE accounts_sessions (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts_users (id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX accounts_sessions_user ON accounts_sessions (user_id);

-- Random values a passkey has to sign. Each is used once and lives for five minutes.
CREATE TABLE accounts_challenges (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  act TEXT NOT NULL,
  user_id TEXT,
  origin TEXT NOT NULL,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE accounts_recovery (
  user_id TEXT PRIMARY KEY REFERENCES accounts_users (id) ON DELETE CASCADE,
  hash TEXT NOT NULL UNIQUE
) STRICT, WITHOUT ROWID;

CREATE TABLE games_data (
  game TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES accounts_users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  version INTEGER NOT NULL,
  size INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (game, user_id, name)
) STRICT;
CREATE INDEX games_data_user ON games_data (user_id);
