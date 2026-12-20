CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`git_name` text,
	`git_email` text,
	`agent` text DEFAULT 'claude' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `trusted_repos` (
	`path` text PRIMARY KEY NOT NULL,
	`trusted_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `spaces` ADD `profile_id` text DEFAULT 'pr_personal' NOT NULL;--> statement-breakpoint
INSERT INTO `profiles` (`id`, `name`, `agent`, `created_at`) VALUES ('pr_personal', 'Personal', 'claude', 0);
