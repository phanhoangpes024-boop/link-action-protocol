CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`service` text NOT NULL,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_key_unique` ON `bookings` (`key`);--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_slot` ON `bookings` (`service`,`date`,`time`);--> statement-breakpoint
CREATE INDEX `bookings_date` ON `bookings` (`date`);