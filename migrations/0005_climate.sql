CREATE TABLE `climate_readings` (
	`id` integer PRIMARY KEY NOT NULL,
	`sensor_id` text NOT NULL,
	`measured_at` integer NOT NULL,
	`co2` integer,
	`temperature` real,
	`humidity` real,
	FOREIGN KEY (`sensor_id`) REFERENCES `sensors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `climate_sensor_time_idx` ON `climate_readings` (`sensor_id`,`measured_at`);--> statement-breakpoint
CREATE TABLE `sensors` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`key_hash` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sensors_key_hash_unique` ON `sensors` (`key_hash`);--> statement-breakpoint
CREATE INDEX `sensors_user_idx` ON `sensors` (`user_id`);