-- Zwei Personen: Anmeldename, Anmeldesperre je Konto und Absender, Teilen von Rezepten (Standard aus), Einladungscode.
-- Vorhandene Daten bleiben unverändert: das erste Konto behält die Kennung owner und hat noch keinen Namen.
CREATE TABLE `invites` (
	`hash` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `auth_accounts` ADD `name` text;--> statement-breakpoint
ALTER TABLE `auth_attempts` ADD `key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `library` ADD `shared` integer DEFAULT 0 NOT NULL;