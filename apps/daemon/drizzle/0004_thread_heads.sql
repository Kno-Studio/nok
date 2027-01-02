CREATE TABLE `plan_usage` (
	`agent` text PRIMARY KEY NOT NULL,
	`windows` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `thread_heads` (
	`thread_id` text PRIMARY KEY NOT NULL,
	`seq` integer NOT NULL,
	`first_seq` integer NOT NULL,
	`parent_id` text,
	`forked_from` text,
	`forked_at` integer,
	`deleted` integer NOT NULL,
	`sessions` text NOT NULL,
	`head` text,
	FOREIGN KEY (`thread_id`) REFERENCES `threads`(`id`) ON UPDATE no action ON DELETE cascade
);
