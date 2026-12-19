ALTER TABLE `class_assignments` ADD `kind` text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE `class_assignments` ADD `due_at` integer;