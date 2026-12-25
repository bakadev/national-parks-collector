CREATE TABLE "visit" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"park_slug" text NOT NULL,
	"year" integer NOT NULL,
	"month" integer,
	"day" integer,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visit" ADD CONSTRAINT "visit_collected_park_fk" FOREIGN KEY ("user_id","park_slug") REFERENCES "public"."collected_park"("user_id","park_slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "visit_user_park_idx" ON "visit" USING btree ("user_id","park_slug");