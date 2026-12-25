-- Each player's best Daily Run per day. Scores are tenths of a metre.
CREATE TABLE runs (
  day TEXT NOT NULL,
  name_key TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (day, name_key)
);
