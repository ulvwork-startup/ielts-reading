ALTER TABLE `passages` ADD `status` text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE `passages` ADD `lexical_profile` text;--> statement-breakpoint
ALTER TABLE `passages` ADD `estimated_difficulty` real;--> statement-breakpoint
ALTER TABLE `passages` ADD `generation` text;