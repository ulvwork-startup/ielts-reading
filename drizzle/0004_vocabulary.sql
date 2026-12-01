CREATE TABLE `vocab_reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card_id` integer NOT NULL,
	`rating` integer NOT NULL,
	`reviewed_at` integer NOT NULL,
	`revlog` text NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `vocab_cards`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vocab_reviews_card_idx` ON `vocab_reviews` (`card_id`);--> statement-breakpoint
ALTER TABLE `vocab_cards` ADD `surface` text;--> statement-breakpoint
ALTER TABLE `vocab_cards` ADD `pos` text;