CREATE TABLE `tutor_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`passage_id` integer,
	`question_number` integer NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`after_answer` integer DEFAULT false NOT NULL,
	`blocked` integer DEFAULT false NOT NULL,
	`model` text,
	`cost` real DEFAULT 0 NOT NULL,
	`prompt_tokens` integer,
	`completion_tokens` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`passage_id`) REFERENCES `passages`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tutor_messages_user_idx` ON `tutor_messages` (`user_id`,`created_at`);