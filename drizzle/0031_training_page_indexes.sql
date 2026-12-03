-- The training page, phase 5: the indexes its reads actually need.
--
-- The Activity tab reads `audit_logs` one training at a time, newest first. The
-- existing indexes serve "by person" and "by date across the deployment", and the
-- partial one serves notification history only, so this query would have walked
-- the whole append-only table and sorted it. The table only grows, so the cost of
-- not having this index grows with it.
--
-- `(entity, entity_id)` leads so the planner can find one training's entries
-- without a scan; `created_at DESC` means the newest slice comes off the index in
-- order, with no sort step. It also serves any future "history of this thing" read
-- for other entity types, which is why it is not partial to `training`.

CREATE INDEX IF NOT EXISTS audit_logs_entity_idx
  ON audit_logs (entity, entity_id, created_at DESC);
