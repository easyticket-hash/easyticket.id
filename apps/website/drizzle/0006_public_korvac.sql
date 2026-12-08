CREATE TABLE `merchant_registration_details` (
	`application_id` integer PRIMARY KEY NOT NULL,
	`submission_key` text NOT NULL,
	`access_hash` text NOT NULL,
	`province` text NOT NULL,
	`referral` text DEFAULT '' NOT NULL,
	`marketing_bd` text DEFAULT '' NOT NULL,
	`documents` text DEFAULT '[]' NOT NULL,
	`email_verified_at` text,
	`code_hash` text,
	`code_expires_at` text,
	`sent_at` text,
	`send_count` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `merchant_applications`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_registration_details_submission_key_unique` ON `merchant_registration_details` (`submission_key`);