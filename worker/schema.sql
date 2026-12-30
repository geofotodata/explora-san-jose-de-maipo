-- Dedicated staging database. Never point to the Monitor ZOIT database.
CREATE TABLE IF NOT EXISTS operational_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  draft_json TEXT NOT NULL,
  draft_rev INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TEXT,
  public_json TEXT,
  public_rev INTEGER,
  published_by TEXT,
  published_at TEXT
);
CREATE TABLE IF NOT EXISTS operational_audit (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL CHECK(action IN ('draft','publish')),
  revision INTEGER NOT NULL,
  actor TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_draft AFTER UPDATE OF draft_rev ON operational_state
WHEN NEW.draft_rev != OLD.draft_rev
BEGIN
  INSERT INTO operational_audit(action,revision,actor,at) VALUES('draft',NEW.draft_rev,NEW.updated_by,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS audit_publish AFTER UPDATE OF public_rev ON operational_state
WHEN NEW.public_rev IS NOT OLD.public_rev
BEGIN
  INSERT INTO operational_audit(action,revision,actor,at) VALUES('publish',NEW.public_rev,NEW.published_by,NEW.published_at);
END;
CREATE TABLE IF NOT EXISTS source_checks (
  source_id TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL,
  outcome TEXT NOT NULL,
  digest TEXT,
  review_required INTEGER NOT NULL CHECK(review_required IN (0,1)),
  changed_at TEXT
);
