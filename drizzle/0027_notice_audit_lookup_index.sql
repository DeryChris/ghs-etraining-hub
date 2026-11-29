CREATE INDEX "audit_logs_notification_entity_idx"
  ON "audit_logs" USING btree ("entity_id", "action", "user_id")
  WHERE "entity" = 'notification';
