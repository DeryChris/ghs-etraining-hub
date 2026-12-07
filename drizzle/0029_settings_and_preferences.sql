-- Settings, phase 1 and 2.
--
-- Two tables, because two different things were being stored in the same place:
-- values an administrator changes for the whole deployment, and choices one
-- person makes about their own screen.
--
--   system_settings     key/value, one row per setting, who changed it and when.
--   user_preferences    one row per person: appearance, and which notification
--                       categories they want to see.
--
-- Nothing here duplicates the audit trail. A change to a system setting is also
-- written to audit_logs inside the same transaction, with the old and new value.

CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  -- The three states the theme has always had; "system" means follow the device.
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  density text NOT NULL DEFAULT 'comfortable' CHECK (density IN ('comfortable', 'compact')),
  text_size text NOT NULL DEFAULT 'default' CHECK (text_size IN ('default', 'large')),
  motion text NOT NULL DEFAULT 'system' CHECK (motion IN ('system', 'reduced')),
  -- Category toggles: { "trainings": true, "messages": false, ... }. An empty
  -- object means "every category", which is what a new account gets.
  notification_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
