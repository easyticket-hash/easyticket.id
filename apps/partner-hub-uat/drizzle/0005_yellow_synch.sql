CREATE TABLE `booking_verifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`challenge_id` text NOT NULL,
	`email` text NOT NULL,
	`code_hash` text NOT NULL,
	`verification_token_hash` text,
	`expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`verified_at` text,
	`consumed_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `booking_verifications_challenge_id_unique` ON `booking_verifications` (`challenge_id`);--> statement-breakpoint
CREATE INDEX `booking_verifications_email_created_idx` ON `booking_verifications` (`email`,`created_at`);