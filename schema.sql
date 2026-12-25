-- Internship board schema (SQLite). Extends the EdVyro sample: same table names, more fields.
-- Booleans are 0/1; skills are a JSON array stored as text.
CREATE TABLE IF NOT EXISTS internships (
    id                TEXT PRIMARY KEY CHECK (id GLOB 'INT-[0-9][0-9][0-9]*'),
    title             TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 80),
    domain            TEXT NOT NULL,
    mode              TEXT NOT NULL CHECK (mode IN ('Remote', 'Hybrid', 'On-site')),
    location          TEXT NOT NULL,
    skills            TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(skills)),
    openings          INTEGER NOT NULL CHECK (openings BETWEEN 1 AND 50),
    duration_weeks    INTEGER NOT NULL CHECK (duration_weeks BETWEEN 1 AND 26),
    apply_by          TEXT NOT NULL,            -- YYYY-MM-DD
    applications_open INTEGER NOT NULL DEFAULT 1 CHECK (applications_open IN (0, 1)),
    summary           TEXT NOT NULL DEFAULT '',
    team              TEXT NOT NULL DEFAULT '',
    organisation      TEXT NOT NULL DEFAULT 'Tarang Learning Collective'
);

CREATE TABLE IF NOT EXISTS applications (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    internship_id   TEXT NOT NULL REFERENCES internships(id) ON DELETE CASCADE,
    applicant_name  TEXT NOT NULL,
    applicant_email TEXT NOT NULL COLLATE NOCASE,
    portfolio_url   TEXT,
    message         TEXT,
    created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (internship_id, applicant_email)
);

CREATE INDEX IF NOT EXISTS idx_internships_domain ON internships(domain);
CREATE INDEX IF NOT EXISTS idx_internships_mode ON internships(mode);
