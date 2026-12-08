CREATE TABLE `merchant_leads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sales_user_id` integer NOT NULL,
	`merchant_id` integer,
	`business_name` text NOT NULL,
	`contact_name` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`whatsapp` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'Wisata' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sales_commissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sales_user_id` integer NOT NULL,
	`merchant_id` integer NOT NULL,
	`booking_id` integer,
	`event_key` text NOT NULL,
	`type` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`reviewed_at` text,
	`review_note` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sales_commissions_event_key_unique` ON `sales_commissions` (`event_key`);--> statement-breakpoint
CREATE TABLE `bd_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sales_user_id` integer NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bd_sessions_token_hash_unique` ON `bd_sessions` (`token_hash`);--> statement-breakpoint
CREATE TABLE `sales_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text DEFAULT '0' NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sales_users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sales_users_email_unique` ON `sales_users` (`email`);--> statement-breakpoint
ALTER TABLE `bookings` ADD `sales_user_id` integer;--> statement-breakpoint
ALTER TABLE `bookings` ADD `referral_code` text;--> statement-breakpoint
ALTER TABLE `bookings` ADD `sales_commission_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `merchants` ADD `sales_user_id` integer;--> statement-breakpoint
ALTER TABLE `merchants` ADD `referral_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `merchants_referral_code_unique` ON `merchants` (`referral_code`);