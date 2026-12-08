CREATE TABLE `affiliate_application_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`email` text NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`used_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `affiliate_applications` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`city` text NOT NULL,
	`partner_type` text NOT NULL,
	`organization` text DEFAULT '' NOT NULL,
	`promotion` text NOT NULL,
	`consent_at` text NOT NULL,
	`access_hash` text NOT NULL,
	`status` text DEFAULT 'awaiting_email' NOT NULL,
	`email_verified_at` text,
	`review_note` text DEFAULT '' NOT NULL,
	`reviewed_at` text,
	`reviewed_by` text,
	`affiliate_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliate_applications_email_unique` ON `affiliate_applications` (`email`);