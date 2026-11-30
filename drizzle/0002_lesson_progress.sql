CREATE TABLE `lesson_progress` (
	`user_id` text NOT NULL,
	`question_type` text NOT NULL,
	`stage` text DEFAULT 'example' NOT NULL,
	`best_score` real,
	`attempts` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	`passed_at` integer,
	PRIMARY KEY(`user_id`, `question_type`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
