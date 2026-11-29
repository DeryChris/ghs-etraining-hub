ALTER TABLE "notifications"
  ADD COLUMN "sender_id" uuid,
  ADD COLUMN "audience_summary" text,
  ADD COLUMN "recipient_count" integer,
  ADD COLUMN "withdrawn_at" timestamp with time zone,
  ADD COLUMN "withdrawn_by_id" uuid;
--> statement-breakpoint
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_sender_id_users_id_fk"
    FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "notifications_withdrawn_by_id_users_id_fk"
    FOREIGN KEY ("withdrawn_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX "notifications_sender_published_idx" ON "notifications" USING btree ("sender_id", "published_at");
--> statement-breakpoint
CREATE INDEX "notifications_withdrawn_at_idx" ON "notifications" USING btree ("withdrawn_at");
--> statement-breakpoint
ALTER TABLE "notification_recipients"
  ADD COLUMN "district_id_snapshot" uuid,
  ADD COLUMN "district_name_snapshot" text,
  ADD COLUMN "grade_snapshot" text,
  ADD COLUMN "directorate_snapshot" text;
--> statement-breakpoint
CREATE TABLE "notice_drafts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_by_id" uuid NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "body" text DEFAULT '' NOT NULL,
  "type" "notification_type" DEFAULT 'MATERIAL_UPDATE' NOT NULL,
  "priority" "notification_priority" DEFAULT 'MEDIUM' NOT NULL,
  "expires_in_days" integer,
  "audience_rules" jsonb DEFAULT '{"groups":[]}'::jsonb NOT NULL,
  "published_notification_id" uuid,
  "published_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "deleted_by_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notice_drafts"
  ADD CONSTRAINT "notice_drafts_created_by_id_users_id_fk"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE,
  ADD CONSTRAINT "notice_drafts_published_notification_id_notifications_id_fk"
    FOREIGN KEY ("published_notification_id") REFERENCES "notifications"("id") ON DELETE SET NULL,
  ADD CONSTRAINT "notice_drafts_deleted_by_id_users_id_fk"
    FOREIGN KEY ("deleted_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX "notice_drafts_owner_updated_idx" ON "notice_drafts" USING btree ("created_by_id", "updated_at");
--> statement-breakpoint
CREATE INDEX "notice_drafts_published_notification_idx" ON "notice_drafts" USING btree ("published_notification_id");
