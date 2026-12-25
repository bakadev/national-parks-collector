ALTER TABLE "share_link" ADD COLUMN "show_visits" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "visit" ADD COLUMN "public" boolean DEFAULT false NOT NULL;