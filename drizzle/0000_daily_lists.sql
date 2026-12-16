CREATE TABLE `daily_lists` (
	`user_id` text NOT NULL,
	`list_date` text NOT NULL,
	`items` text NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`user_id`, `list_date`)
);
