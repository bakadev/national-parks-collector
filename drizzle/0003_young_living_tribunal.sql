CREATE TABLE "wishlisted_park" (
	"user_id" text NOT NULL,
	"park_slug" text NOT NULL,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wishlisted_park_user_id_park_slug_pk" PRIMARY KEY("user_id","park_slug")
);
--> statement-breakpoint
ALTER TABLE "wishlisted_park" ADD CONSTRAINT "wishlisted_park_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;