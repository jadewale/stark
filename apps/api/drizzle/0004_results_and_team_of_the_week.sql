CREATE TYPE "public"."player_position" AS ENUM('GK', 'DEF', 'MID', 'FWD');--> statement-breakpoint
CREATE TABLE "game_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"game_id" uuid NOT NULL,
	"posted_by" text,
	"notes" text,
	CONSTRAINT "game_results_game" UNIQUE("game_id")
);
--> statement-breakpoint
CREATE TABLE "team_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"result_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"goals" integer NOT NULL,
	CONSTRAINT "team_scores_result_team" UNIQUE("result_id","team_id"),
	CONSTRAINT "team_scores_goals_range" CHECK ("team_scores"."goals" between 0 and 99)
);
--> statement-breakpoint
CREATE TABLE "player_match_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"game_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"goals" integer DEFAULT 0 NOT NULL,
	"assists" integer DEFAULT 0 NOT NULL,
	"clean_sheet" boolean DEFAULT false NOT NULL,
	"motm" boolean DEFAULT false NOT NULL,
	CONSTRAINT "player_match_stats_game_user" UNIQUE("game_id","user_id"),
	CONSTRAINT "player_match_stats_goals_range" CHECK ("player_match_stats"."goals" between 0 and 99),
	CONSTRAINT "player_match_stats_assists_range" CHECK ("player_match_stats"."assists" between 0 and 99)
);
--> statement-breakpoint
CREATE TABLE "team_of_the_week" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"week_start" date NOT NULL,
	"format" "game_format" NOT NULL,
	"formation" text NOT NULL,
	"summary" text NOT NULL,
	"model" text NOT NULL,
	CONSTRAINT "team_of_the_week_week" UNIQUE("week_start")
);
--> statement-breakpoint
CREATE TABLE "team_of_the_week_players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"team_of_the_week_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"position" "player_position" NOT NULL,
	"reason" text NOT NULL,
	"overall" real,
	"games" integer NOT NULL,
	"wins" integer NOT NULL,
	"goals" integer NOT NULL,
	"assists" integer NOT NULL,
	"clean_sheets" integer NOT NULL,
	"motm" integer NOT NULL,
	CONSTRAINT "team_of_the_week_players_user" UNIQUE("team_of_the_week_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_scores" ADD CONSTRAINT "team_scores_result_id_game_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "public"."game_results"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_scores" ADD CONSTRAINT "team_scores_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_match_stats" ADD CONSTRAINT "player_match_stats_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_match_stats" ADD CONSTRAINT "player_match_stats_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_match_stats" ADD CONSTRAINT "player_match_stats_member" FOREIGN KEY ("game_id","user_id") REFERENCES "public"."team_members"("game_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_of_the_week_players" ADD CONSTRAINT "team_of_the_week_players_team_of_the_week_id_team_of_the_week_id_fk" FOREIGN KEY ("team_of_the_week_id") REFERENCES "public"."team_of_the_week"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_of_the_week_players" ADD CONSTRAINT "team_of_the_week_players_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_match_stats_one_motm" ON "player_match_stats" USING btree ("game_id") WHERE "player_match_stats"."motm";