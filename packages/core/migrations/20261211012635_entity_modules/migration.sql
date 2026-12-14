CREATE TABLE "auth_accounts" (
	"id" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_verifications" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY,
	"_tag" text NOT NULL,
	"location_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_tag_matches_details_chk" CHECK ("_tag" = "details"->>'_tag'),
	CONSTRAINT "events_starts_at_quarter_hour_chk" CHECK (EXTRACT(EPOCH FROM "starts_at") % 900 = 0)
);
--> statement-breakpoint
CREATE TABLE "guests" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"photo" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" text PRIMARY KEY,
	"title" text NOT NULL,
	"address" text,
	"city" text NOT NULL,
	"region" text NOT NULL,
	"zip" text NOT NULL,
	"country" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"timezone" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "locations_latitude_chk" CHECK ("latitude" >= -90 AND "latitude" <= 90),
	CONSTRAINT "locations_longitude_chk" CHECK ("longitude" >= -180 AND "longitude" <= 180)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"name" text NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
CREATE TABLE "visit_guests" (
	"visit_id" text,
	"guest_id" text,
	"user_id" text NOT NULL,
	CONSTRAINT "visit_guests_pkey" PRIMARY KEY("visit_id","guest_id")
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"id" text PRIMARY KEY,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_account_id_idx" ON "auth_accounts" ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_token_idx" ON "auth_sessions" ("token");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications" ("identifier");--> statement-breakpoint
CREATE INDEX "events_location_id_starts_at_idx" ON "events" ("location_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "events_implicit_location_starts_at_uidx" ON "events" ("location_id","starts_at") WHERE "_tag" = 'implicit';--> statement-breakpoint
CREATE INDEX "guests_user_id_active_idx" ON "guests" ("user_id") WHERE "archived_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "guests_id_user_id_uidx" ON "guests" ("id","user_id");--> statement-breakpoint
CREATE INDEX "guests_user_id_idx" ON "guests" ("user_id");--> statement-breakpoint
CREATE INDEX "locations_zip_idx" ON "locations" ("zip");--> statement-breakpoint
CREATE INDEX "locations_city_region_idx" ON "locations" ("city","region");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" ("email");--> statement-breakpoint
CREATE INDEX "visit_guests_user_id_idx" ON "visit_guests" ("user_id");--> statement-breakpoint
CREATE INDEX "visit_guests_guest_id_idx" ON "visit_guests" ("guest_id");--> statement-breakpoint
CREATE UNIQUE INDEX "visits_event_id_user_id_uidx" ON "visits" ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "visits_user_id_idx" ON "visits" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "visits_id_user_id_uidx" ON "visits" ("id","user_id");--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_location_id_locations_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visit_guests" ADD CONSTRAINT "visit_guests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visit_guests" ADD CONSTRAINT "visit_guests_visit_owner_fk" FOREIGN KEY ("visit_id","user_id") REFERENCES "visits"("id","user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visit_guests" ADD CONSTRAINT "visit_guests_guest_owner_fk" FOREIGN KEY ("guest_id","user_id") REFERENCES "guests"("id","user_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_event_id_events_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;