CREATE TABLE `tago_departures` (
	`slot` integer PRIMARY KEY NOT NULL,
	`service_date` text NOT NULL,
	`refreshed_at` integer NOT NULL,
	`retry_at` integer NOT NULL,
	`body` text NOT NULL
);
