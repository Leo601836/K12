CREATE TABLE `knowledge_node_edges` (
	`from_node_id` text NOT NULL,
	`to_node_id` text NOT NULL,
	`relation_type` text DEFAULT 'prerequisite' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`from_node_id`, `to_node_id`, `relation_type`),
	FOREIGN KEY (`from_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `knowledge_node_edges_to_idx` ON `knowledge_node_edges` (`to_node_id`,`relation_type`);--> statement-breakpoint
CREATE TABLE `platform_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_id` text,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_categories_parent_name_uq` ON `platform_categories` (`parent_id`,`name`);--> statement-breakpoint
CREATE INDEX `platform_categories_parent_idx` ON `platform_categories` (`parent_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `platform_resource_categories` (
	`resource_id` text NOT NULL,
	`category_id` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`resource_id`, `category_id`),
	FOREIGN KEY (`resource_id`) REFERENCES `platform_resources`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `platform_categories`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `platform_resource_categories_category_idx` ON `platform_resource_categories` (`category_id`,`resource_id`);--> statement-breakpoint
CREATE TABLE `platform_tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_tracks_name_uq` ON `platform_tracks` (`name`);
--> statement-breakpoint
INSERT INTO `platform_tracks` (`id`,`name`,`description`,`sort_order`) VALUES
('gaokao','普通高考','面向高中课程学习、地区考试适配与高考提分闭环。',10),
('qiangji','强基计划','面向课内基础、学科潜力、校测能力与年度要求。',20),
('competition','学科竞赛','面向理论、证明、方法树、赛事阶段与套题复盘。',30);
--> statement-breakpoint
INSERT INTO `platform_categories` (`id`,`parent_id`,`name`,`description`,`sort_order`) VALUES
('cat-course',NULL,'课程','系统化课程与专题学习产品。',10),
('cat-practice',NULL,'练习与测评','题组、作业、诊断、再测与模拟测评。',20),
('cat-material',NULL,'资料','讲义、文章、视频与学习材料。',30),
('cat-service',NULL,'学习服务','试卷诊断、学习计划、辅导与结果验收。',40),
('cat-knowledge','cat-course','知识精讲','按知识节点组织的概念、例题与迁移内容。',11),
('cat-special','cat-course','专题课程','按能力链和综合问题组织的专题内容。',12),
('cat-diagnosis','cat-service','诊断与补弱','从真实证据到补弱、训练和再测的闭环服务。',41);
--> statement-breakpoint
INSERT INTO `platform_resource_categories` (`resource_id`,`category_id`,`is_primary`)
SELECT `id`, CASE WHEN `grade`='g3' AND `track`='gaokao' THEN 'cat-diagnosis' WHEN `grade`='g1' THEN 'cat-knowledge' ELSE 'cat-special' END, 1
FROM `platform_resources`;
