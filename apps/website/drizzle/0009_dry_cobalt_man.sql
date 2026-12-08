CREATE TABLE `merchant_login_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key_hash` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `merchant_login_attempts_key_created_idx` ON `merchant_login_attempts` (`key_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `merchant_staff` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`merchant_id` integer NOT NULL,
	`full_name` text NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`destination_ids` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`must_change_password` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`merchant_id`) REFERENCES `merchants`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_staff_email_unique` ON `merchant_staff` (`email`);--> statement-breakpoint
CREATE INDEX `merchant_staff_merchant_idx` ON `merchant_staff` (`merchant_id`);--> statement-breakpoint
CREATE TABLE `merchant_staff_audit` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`merchant_id` integer NOT NULL,
	`staff_id` integer NOT NULL,
	`action` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `e_tickets` ADD `checked_in_staff_id` integer REFERENCES merchant_staff(id);--> statement-breakpoint
ALTER TABLE `merchant_sessions` ADD `staff_id` integer REFERENCES merchant_staff(id);