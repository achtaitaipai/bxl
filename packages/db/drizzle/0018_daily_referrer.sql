CREATE TABLE `daily_referrer` (
	`day` text NOT NULL,
	`host` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `host`)
);
