-- Audience relationships that existed only as free text.
--
-- A person's facility and sub-district were typed into the staff sheet and kept
-- as strings, so "everyone at Wa Regional Hospital" could only be addressed by
-- matching spellings. The establishment list already in `facilities` and
-- `sub_districts` is resolved here, once, and the import keeps it current.
--
-- The match is deliberately conservative: same district, same name modulo case
-- and surrounding whitespace. A person whose facility is not in the list keeps
-- a null link and is therefore not addressable by facility — better than putting
-- them in a queue they do not belong to.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "facility_id" uuid;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "sub_district_id" uuid;

DO $$
BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_facility_id_facilities_id_fk"
    FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_sub_district_id_sub_districts_id_fk"
    FOREIGN KEY ("sub_district_id") REFERENCES "sub_districts"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

UPDATE "users" u
SET "facility_id" = f."id"
FROM "facilities" f
WHERE u."facility_id" IS NULL
  AND u."district_id" IS NOT NULL
  AND f."district_id" = u."district_id"
  AND lower(btrim(u."facility")) = lower(btrim(f."name"));

UPDATE "users" u
SET "sub_district_id" = s."id"
FROM "sub_districts" s
WHERE u."sub_district_id" IS NULL
  AND u."district_id" IS NOT NULL
  AND s."district_id" = u."district_id"
  AND lower(btrim(u."sub_district")) = lower(btrim(s."name"));

CREATE INDEX IF NOT EXISTS "users_facility_id_idx" ON "users" ("facility_id");
CREATE INDEX IF NOT EXISTS "users_sub_district_id_idx" ON "users" ("sub_district_id");

-- Who attended a training, as people rather than a head count.
CREATE TABLE IF NOT EXISTS "training_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "training_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "recorded_by_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "training_participants_training_id_training_sessions_id_fk"
    FOREIGN KEY ("training_id") REFERENCES "training_sessions"("id") ON DELETE CASCADE,
  CONSTRAINT "training_participants_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "training_participants_recorded_by_id_users_id_fk"
    FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "training_participants_training_user_idx"
  ON "training_participants" ("training_id", "user_id");
CREATE INDEX IF NOT EXISTS "training_participants_user_idx"
  ON "training_participants" ("user_id");
