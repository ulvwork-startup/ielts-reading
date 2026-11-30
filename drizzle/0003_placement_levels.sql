CREATE TABLE `placement_tests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`seed` integer NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`current` text,
	`steps` text NOT NULL,
	`theta` real,
	`se` real,
	`band` real,
	`band_low` real,
	`band_high` real,
	`cefr` text,
	`stop_reason` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `placement_tests_user_idx` ON `placement_tests` (`user_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `level` real;--> statement-breakpoint
ALTER TABLE `users` ADD `level_start_answer_id` integer DEFAULT 0 NOT NULL;