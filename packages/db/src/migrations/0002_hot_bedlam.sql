ALTER TABLE "carts" ADD COLUMN "group_code" text;--> statement-breakpoint
ALTER TABLE "group_carts" ADD COLUMN "order_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "group_code" text;