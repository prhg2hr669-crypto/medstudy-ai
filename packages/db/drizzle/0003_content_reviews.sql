CREATE TABLE "content_reviews" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"item_kind" text NOT NULL,
	"item_id" text NOT NULL,
	"content_hash" text NOT NULL,
	"decision" text NOT NULL,
	"checklist" jsonb NOT NULL,
	"notes" text,
	"reviewer_id" uuid,
	"reviewer_name" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_reviews" ADD CONSTRAINT "content_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_reviews_item_idx" ON "content_reviews" USING btree ("item_kind","item_id","created_at");--> statement-breakpoint
-- Review decisions are append-only: a signed decision is never changed or removed.
-- The one update allowed is the foreign key going to null when the reviewer's
-- account is deleted; the signature (reviewer_name) stays.
CREATE FUNCTION "content_reviews_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.reviewer_id IS NULL AND OLD.reviewer_id IS NOT NULL
    AND (NEW.id, NEW.item_kind, NEW.item_id, NEW.content_hash, NEW.decision, NEW.checklist, NEW.notes, NEW.reviewer_name, NEW.snapshot, NEW.created_at)
      IS NOT DISTINCT FROM (OLD.id, OLD.item_kind, OLD.item_id, OLD.content_hash, OLD.decision, OLD.checklist, OLD.notes, OLD.reviewer_name, OLD.snapshot, OLD.created_at)
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'content_reviews is append-only: a signed review decision cannot be changed or deleted';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "content_reviews_append_only" BEFORE UPDATE OR DELETE ON "content_reviews" FOR EACH ROW EXECUTE FUNCTION "content_reviews_append_only"();
