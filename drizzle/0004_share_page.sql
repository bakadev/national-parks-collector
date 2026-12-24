ALTER TABLE "share_link" ALTER COLUMN "enabled" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "share_link" ADD COLUMN "used" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "share_link" ADD COLUMN "show_name" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "share_link" ADD COLUMN "show_map" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "share_link" ADD COLUMN "show_milestones" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- Every link made before this was already live or deliberately turned off.
UPDATE "share_link" SET "used" = true;
