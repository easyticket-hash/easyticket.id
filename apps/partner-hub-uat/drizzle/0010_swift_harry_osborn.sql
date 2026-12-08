CREATE TABLE `affiliate_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`note` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_commissions` (
	`booking_id` integer PRIMARY KEY NOT NULL,
	`affiliate_id` text NOT NULL,
	`amount` integer NOT NULL,
	`paid_amount` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`refunded` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_login_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`reset_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_orders` (
	`booking_id` integer PRIMARY KEY NOT NULL,
	`affiliate_id` text NOT NULL,
	`code` text NOT NULL,
	`commission_type` text,
	`commission_value` integer,
	`agreement` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_payout_items` (
	`booking_id` integer PRIMARY KEY NOT NULL,
	`payout_id` text NOT NULL,
	`amount` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`affiliate_id` text NOT NULL,
	`amount` integer NOT NULL,
	`bank` text NOT NULL,
	`account` text NOT NULL,
	`holder` text NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`proof_key` text,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`paid_at` text
);
--> statement-breakpoint
CREATE TABLE `affiliate_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`affiliate_id` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_touches` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`affiliate_id` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`code` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`commission_type` text,
	`commission_value` integer,
	`agreement` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliates_email_unique` ON `affiliates` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `affiliates_code_unique` ON `affiliates` (`code`);