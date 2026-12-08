CREATE TABLE `eticket_email_deliveries` (
	`order_code` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'not_sent' NOT NULL,
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`last_attempt_at` text,
	`message_id` text,
	`last_error` text,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
