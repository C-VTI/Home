CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`position` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pages_user_slug_idx` ON `pages` (`user_id`,`slug`);--> statement-breakpoint
ALTER TABLE `widgets` ADD `page_id` text REFERENCES pages(id) ON DELETE cascade;--> statement-breakpoint
CREATE INDEX `widgets_page_idx` ON `widgets` (`page_id`,`position`);--> statement-breakpoint
-- Jeder bestehende Benutzer bekommt eine Seite "Home" mit allen bisherigen Widgets.
INSERT INTO `pages` (`id`, `user_id`, `name`, `slug`, `position`)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
             substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
       `id`, 'Home', 'home', 0
FROM `users`;--> statement-breakpoint
UPDATE `widgets` SET `page_id` = (SELECT `pages`.`id` FROM `pages` WHERE `pages`.`user_id` = `widgets`.`user_id`);
