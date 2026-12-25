CREATE TABLE `meals` (
	`id` text PRIMARY KEY NOT NULL,
	`user` text NOT NULL,
	`date` text NOT NULL,
	`data` text NOT NULL,
	`photo` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meals_user_date` ON `meals` (`user`,`date`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`user` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL
);
