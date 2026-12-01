CREATE TABLE `mock_tests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`passages` text NOT NULL,
	`started_at` integer NOT NULL,
	`deadline_at` integer NOT NULL,
	`responses` text NOT NULL,
	`timing` text,
	`submitted_at` integer,
	`auto_submitted` integer DEFAULT false NOT NULL,
	`attempt_ids` text,
	`score` integer,
	`max_score` integer,
	`band` real,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mock_tests_user_idx` ON `mock_tests` (`user_id`);--> statement-breakpoint
CREATE TABLE `speed_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`passage_id` integer,
	`kind` text NOT NULL,
	`round` integer DEFAULT 1 NOT NULL,
	`words` integer DEFAULT 0 NOT NULL,
	`ms` integer NOT NULL,
	`wpm` integer,
	`correct` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`counted` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`passage_id`) REFERENCES `passages`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `speed_records_user_idx` ON `speed_records` (`user_id`,`kind`);