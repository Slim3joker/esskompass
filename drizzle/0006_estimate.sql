-- Verbrauchsschätzung: „Tag vollständig“ je Tag (0 offen, 1 vollständig, 2 wenig, aber bestätigt)
-- und das selbst bestätigte Tagesziel. Vorhandene Tage bleiben offen, niemand bekommt ein neues Ziel.
CREATE TABLE `targets` (
	`user` text PRIMARY KEY NOT NULL,
	`kcal` integer,
	`goal` text NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `daily` ADD `complete` integer DEFAULT 0 NOT NULL;