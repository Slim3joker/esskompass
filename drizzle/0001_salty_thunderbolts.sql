CREATE TABLE `daily` (
	`user` text NOT NULL,
	`date` text NOT NULL,
	`water` integer DEFAULT 0 NOT NULL,
	`weight` real,
	PRIMARY KEY(`user`, `date`)
);
--> statement-breakpoint
CREATE TABLE `library` (
	`user` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`user`, `id`)
);
--> statement-breakpoint
CREATE INDEX `library_user_kind` ON `library` (`user`,`kind`);