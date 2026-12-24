CREATE TABLE "player_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"rater_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"attribute_key" text NOT NULL,
	"stars" smallint NOT NULL,
	"note" varchar(280),
	CONSTRAINT "player_ratings_rater_subject_attribute" UNIQUE("rater_id","subject_id","attribute_key"),
	CONSTRAINT "player_ratings_stars_range" CHECK ("player_ratings"."stars" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_rater_id_user_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_subject_id_user_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_ratings_subject_attribute" ON "player_ratings" USING btree ("subject_id","attribute_key");