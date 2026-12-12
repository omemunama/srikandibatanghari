CREATE TABLE `about` (
	`id` integer PRIMARY KEY NOT NULL,
	`founded_year` integer,
	`photo_media_id` integer,
	`legal_docs` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`photo_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "about_singleton" CHECK("about"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `about_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`title` text,
	`body_html` text,
	`vision` text,
	`mission` text,
	`meta_title` text,
	`meta_description` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `about`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `admin_session` (
	`id_hash` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `client` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`name` text NOT NULL,
	`logo_media_id` integer,
	FOREIGN KEY (`logo_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `client_status_sort_idx` ON `client` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `fleet_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`name` text NOT NULL,
	`quantity` integer,
	`photo_media_id` integer,
	FOREIGN KEY (`photo_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `fleet_item_status_sort_idx` ON `fleet_item` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `fleet_item_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`specs` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `fleet_item`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `gallery_item` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`media_id` integer NOT NULL,
	`category` text DEFAULT 'fleet' NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gallery_item_status_sort_idx` ON `gallery_item` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `gallery_item_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`caption` text,
	`alt` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `gallery_item`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `industry` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`icon` text
);
--> statement-breakpoint
CREATE INDEX `industry_status_sort_idx` ON `industry` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `industry_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`name` text,
	`description` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `industry`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`width` integer,
	`height` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_key_unique` ON `media` (`key`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`key` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `service` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`slug` text NOT NULL,
	`photo_media_id` integer,
	FOREIGN KEY (`photo_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `service_slug_unique` ON `service` (`slug`);--> statement-breakpoint
CREATE INDEX `service_status_sort_idx` ON `service` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `service_area` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`name` text NOT NULL,
	`province` text,
	`kind` text DEFAULT 'city' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `service_area_status_sort_idx` ON `service_area` (`status`,`sort_order`);--> statement-breakpoint
CREATE TABLE `service_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`title` text,
	`summary` text,
	`description_html` text,
	`photo_alt` text,
	`meta_title` text,
	`meta_description` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `service`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`company_name` text,
	`phone` text,
	`whatsapp` text,
	`email` text,
	`address` text,
	`social_links` text,
	`logo_media_id` integer,
	`og_media_id` integer,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`logo_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`og_media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "settings_singleton" CHECK("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `settings_translation` (
	`entity_id` integer NOT NULL,
	`locale` text NOT NULL,
	`tagline` text,
	`seo_title` text,
	`seo_description` text,
	PRIMARY KEY(`entity_id`, `locale`),
	FOREIGN KEY (`entity_id`) REFERENCES `settings`(`id`) ON UPDATE no action ON DELETE cascade
);
