-- Notifications, phase 6: a maintenance banner owns the notice it raised.
--
-- Raising a banner also rings the bell for everybody, and until now nothing
-- joined the two records. Taking the banner down therefore left its
-- SYSTEM_MAINTENANCE notification in every feed — a service warning that had
-- already been withdrawn kept sitting in Announcements and Official notices,
-- asking people to act on a window that was over.
--
-- `notification_id` is that join. It is nullable on purpose: banners written
-- before this column existed have no notice to point at, and a banner whose
-- delivery failed must still be a banner. `ON DELETE SET NULL` keeps the banner
-- readable if the notice row ever goes.
--
-- The notice is withdrawn (`withdrawn_at`) rather than deleted, like every other
-- notice: what people were told, and when it stopped being true, is part of the
-- record.

ALTER TABLE maintenance_banner
  ADD COLUMN IF NOT EXISTS notification_id uuid REFERENCES notifications(id) ON DELETE SET NULL;
