CREATE TABLE feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  message TEXT NOT NULL,
  name TEXT,
  email TEXT,
  url TEXT,
  referrer TEXT,
  pages TEXT, -- JSON array of the last few pages in the tab, oldest first
  user_agent TEXT,
  screen TEXT,
  viewport TEXT,
  language TEXT,
  timezone TEXT,
  country TEXT, -- from Cloudflare, not the browser
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX feedback_project_id ON feedback (project, id DESC);
