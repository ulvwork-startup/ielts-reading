CREATE TABLE `uploads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'review' NOT NULL,
	`questions_mode` text NOT NULL,
	`mime_type` text,
	`original` text,
	`title` text DEFAULT '' NOT NULL,
	`paragraphs` text NOT NULL,
	`question_groups` text,
	`passage_id` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`passage_id`) REFERENCES `passages`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `uploads_user_idx` ON `uploads` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `uploads_passage_idx` ON `uploads` (`passage_id`);--> statement-breakpoint
CREATE TABLE `model_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`upload_id` integer,
	`purpose` text NOT NULL,
	`model` text NOT NULL,
	`ok` integer NOT NULL,
	`cost` real DEFAULT 0 NOT NULL,
	`prompt_tokens` integer,
	`completion_tokens` integer,
	`error` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`upload_id`) REFERENCES `uploads`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `model_calls_user_idx` ON `model_calls` (`user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `passages` ALTER COLUMN "track" TO "track" text;--> statement-breakpoint
ALTER TABLE `passages` ALTER COLUMN "difficulty" TO "difficulty" real;--> statement-breakpoint
ALTER TABLE `passages` ADD `owner_user_id` text REFERENCES users(id) ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `passages_owner_idx` ON `passages` (`owner_user_id`);
