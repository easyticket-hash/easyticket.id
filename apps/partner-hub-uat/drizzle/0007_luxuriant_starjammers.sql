CREATE TABLE `merchant_email_verifications` (
	`challenge_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`code_hash` text NOT NULL,
	`code_expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`verified_at` text,
	`token_hash` text,
	`token_expires_at` text,
	`consumed_at` text
);
--> statement-breakpoint
CREATE INDEX `merchant_email_verifications_email_created_idx` ON `merchant_email_verifications` (`email`,`created_at`);--> statement-breakpoint
ALTER TABLE `merchant_registration_details` ADD `verified_challenge_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `merchant_registration_details_verified_challenge_id_unique` ON `merchant_registration_details` (`verified_challenge_id`);