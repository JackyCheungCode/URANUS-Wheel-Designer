CREATE TABLE IF NOT EXISTS wheel_inquiries (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  country TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  design_id TEXT NOT NULL,
  design_name TEXT NOT NULL,
  design_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);

CREATE INDEX IF NOT EXISTS idx_wheel_inquiries_created_at ON wheel_inquiries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wheel_inquiries_email ON wheel_inquiries(email);
