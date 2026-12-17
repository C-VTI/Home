ALTER TABLE `users` ADD `search_engine` text DEFAULT 'google';
--> statement-breakpoint
-- Die Suche wandert vom Widget in die Kopfzeile: Wer ein Such-Widget hatte, behält dessen Suchmaschine
-- (das erste nach Seite und Position); wer keins hatte, bekommt die Suche ausgeschaltet.
UPDATE `users` SET `search_engine` = (
	SELECT json_extract(`w`.`config`, '$.engine')
	FROM `widgets` `w` LEFT JOIN `pages` `p` ON `p`.`id` = `w`.`page_id`
	WHERE `w`.`user_id` = `users`.`id` AND `w`.`type` = 'search'
	ORDER BY `p`.`position`, `w`.`position`
	LIMIT 1
);
--> statement-breakpoint
DELETE FROM `widgets` WHERE `type` = 'search';
