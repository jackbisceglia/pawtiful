CREATE TABLE "saved_locations" (
	"user_id" text,
	"location_id" text,
	CONSTRAINT "saved_locations_pkey" PRIMARY KEY("user_id","location_id")
);
--> statement-breakpoint
CREATE INDEX "saved_locations_location_id_idx" ON "saved_locations" ("location_id");--> statement-breakpoint
ALTER TABLE "saved_locations" ADD CONSTRAINT "saved_locations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "saved_locations" ADD CONSTRAINT "saved_locations_location_id_locations_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE CASCADE;