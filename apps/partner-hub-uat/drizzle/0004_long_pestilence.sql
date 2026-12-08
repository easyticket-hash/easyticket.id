ALTER TABLE `e_tickets` ADD `gross_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `e_tickets` ADD `merchant_net_amount` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `e_tickets` ADD `checked_in_at` text;--> statement-breakpoint
ALTER TABLE `e_tickets` ADD `checked_in_by` text DEFAULT '' NOT NULL;