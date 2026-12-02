-- Settings, phase 3: the maintenance banner.
--
-- One table, at most one live row. A banner is a sentence with a level and a
-- window; the unique index is what makes "the banner" singular, so the page can
-- never show two of them because somebody activated a second instead of editing
-- the first.
--
-- Nothing is deleted when a banner is cleared: `is_active` goes false, so the
-- history of what people were told, and when, survives for the audit trail.

CREATE TABLE IF NOT EXISTS maintenance_banner (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  level text NOT NULL DEFAULT 'INFO' CHECK (level IN ('INFO', 'WARNING', 'CRITICAL')),
  starts_at timestamp with time zone NOT NULL DEFAULT now(),
  ends_at timestamp with time zone,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT maintenance_banner_window CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS maintenance_banner_one_active_idx
  ON maintenance_banner (is_active)
  WHERE is_active;
