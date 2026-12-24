CREATE TABLE "group_cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_cart_id" uuid NOT NULL,
	"dish_id" text NOT NULL,
	"added_by_user_id" uuid NOT NULL,
	"added_by_name" text NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_cart_items_quantity_check" CHECK ("group_cart_items"."quantity" >= 1 AND "group_cart_items"."quantity" <= 20)
);
--> statement-breakpoint
CREATE TABLE "group_carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"host_user_id" uuid NOT NULL,
	"restaurant_id" text,
	"strictest_diet" "diet" DEFAULT 'nonveg' NOT NULL,
	"excluded_allergens" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_carts_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "group_cart_items" ADD CONSTRAINT "group_cart_items_group_cart_id_group_carts_id_fk" FOREIGN KEY ("group_cart_id") REFERENCES "public"."group_carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_cart_items" ADD CONSTRAINT "group_cart_items_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_cart_items" ADD CONSTRAINT "group_cart_items_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_carts" ADD CONSTRAINT "group_carts_host_user_id_users_id_fk" FOREIGN KEY ("host_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_carts" ADD CONSTRAINT "group_carts_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_cart_items_cart_idx" ON "group_cart_items" USING btree ("group_cart_id");--> statement-breakpoint
CREATE INDEX "group_carts_host_idx" ON "group_carts" USING btree ("host_user_id");