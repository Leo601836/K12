CREATE TABLE `knowledge_graph_releases` (
	`id` text PRIMARY KEY NOT NULL,
	`grade` text NOT NULL CHECK (`grade` IN ('g1','g2','g3')),
	`track` text NOT NULL CHECK (`track` IN ('gaokao','qiangji','competition')),
	`subject` text NOT NULL CHECK (`subject` IN ('math','chinese','english','physics','chemistry','biology','history','geography','politics','informatics')),
	`ontology_style` text NOT NULL CHECK (`ontology_style` IN ('knowledge_first_with_question_type_tags','question_task_first')),
	`scope_status` text DEFAULT 'candidate_preview' NOT NULL CHECK (`scope_status` IN ('candidate_preview','published','archived')),
	`source_basis_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`source_basis_json`) AND json_type(`source_basis_json`)='array'),
	`review_boundary` text NOT NULL CHECK (length(trim(`review_boundary`)) > 0),
	`version` text NOT NULL CHECK (length(trim(`version`)) > 0),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_graph_releases_scope_version_uq` ON `knowledge_graph_releases` (`grade`,`track`,`subject`,`version`);
--> statement-breakpoint
CREATE INDEX `knowledge_graph_releases_status_idx` ON `knowledge_graph_releases` (`scope_status`,`grade`,`track`,`subject`);
--> statement-breakpoint
CREATE TABLE `knowledge_graph_release_nodes` (
	`release_id` text NOT NULL,
	`node_id` text NOT NULL,
	`parent_node_id` text,
	`node_kind` text NOT NULL CHECK (`node_kind` IN ('root','knowledge_domain','knowledge_point','question_domain','question_task')),
	`route_phase` text NOT NULL CHECK (length(trim(`route_phase`)) > 0),
	`route_order` integer DEFAULT 0 NOT NULL CHECK (`route_order` >= 0),
	`display_depth` integer DEFAULT 0 NOT NULL CHECK (`display_depth` BETWEEN 0 AND 2),
	`question_types_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`question_types_json`) AND json_type(`question_types_json`)='array'),
	`learning_objectives_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`learning_objectives_json`) AND json_type(`learning_objectives_json`)='array'),
	`method_steps_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`method_steps_json`) AND json_type(`method_steps_json`)='array'),
	`pitfalls_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`pitfalls_json`) AND json_type(`pitfalls_json`)='array'),
	`aliases_json` text DEFAULT '[]' NOT NULL CHECK (json_valid(`aliases_json`) AND json_type(`aliases_json`)='array'),
	`layout_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`layout_json`) AND json_type(`layout_json`)='object'),
	`review_status` text DEFAULT 'candidate' NOT NULL CHECK (`review_status` IN ('candidate','approved','rejected')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY (`release_id`,`node_id`),
	FOREIGN KEY (`release_id`) REFERENCES `knowledge_graph_releases`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`parent_node_id`) REFERENCES `knowledge_nodes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`parent_node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `knowledge_graph_release_nodes_route_idx` ON `knowledge_graph_release_nodes` (`release_id`,`route_phase`,`route_order`);
--> statement-breakpoint
CREATE INDEX `knowledge_graph_release_nodes_parent_idx` ON `knowledge_graph_release_nodes` (`release_id`,`parent_node_id`,`route_order`);
--> statement-breakpoint
CREATE TABLE `knowledge_graph_release_edges` (
	`release_id` text NOT NULL,
	`from_node_id` text NOT NULL,
	`to_node_id` text NOT NULL,
	`relation_type` text NOT NULL CHECK (`relation_type` IN ('contains','learning_sequence','prerequisite','assesses','supports')),
	`sort_order` integer DEFAULT 0 NOT NULL CHECK (`sort_order` >= 0),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	`review_status` text DEFAULT 'candidate' NOT NULL CHECK (`review_status` IN ('candidate','approved','rejected')),
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY (`release_id`,`from_node_id`,`to_node_id`,`relation_type`),
	FOREIGN KEY (`release_id`,`from_node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`release_id`,`to_node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	CHECK (`from_node_id` <> `to_node_id`)
);
--> statement-breakpoint
CREATE INDEX `knowledge_graph_release_edges_to_idx` ON `knowledge_graph_release_edges` (`release_id`,`to_node_id`,`relation_type`);
--> statement-breakpoint
CREATE INDEX `knowledge_graph_release_edges_type_idx` ON `knowledge_graph_release_edges` (`release_id`,`relation_type`,`sort_order`);
--> statement-breakpoint
CREATE TABLE `knowledge_methodology_inventory_match_events` (
	`id` text PRIMARY KEY NOT NULL,
	`release_id` text NOT NULL,
	`inventory_event_id` text NOT NULL,
	`node_id` text NOT NULL,
	`match_type` text NOT NULL CHECK (`match_type` IN ('title_keyword','manifest_topic_ref','existing_topic_mapping','subject_scope_pending_classification','manual')),
	`confidence_bps` integer DEFAULT 0 NOT NULL CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	`grade_stages_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`grade_stages_json`) AND json_type(`grade_stages_json`)='array' AND json_array_length(`grade_stages_json`) > 0),
	`revision_rounds_json` text DEFAULT '["unknown"]' NOT NULL CHECK (json_valid(`revision_rounds_json`) AND json_type(`revision_rounds_json`)='array' AND json_array_length(`revision_rounds_json`) > 0),
	`recency_rank` integer NOT NULL CHECK (`recency_rank` > 0),
	`recency_score_bps` integer NOT NULL CHECK (`recency_score_bps` BETWEEN 0 AND 10000),
	`decision` text DEFAULT 'candidate' NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`matcher_version` text NOT NULL CHECK (length(trim(`matcher_version`)) > 0),
	`matched_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`inventory_event_id`) REFERENCES `methodology_teacher_video_inventory_events`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_methodology_inventory_match_events_identity_uq` ON `knowledge_methodology_inventory_match_events` (`release_id`,`inventory_event_id`,`node_id`,`matcher_version`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_inventory_match_events_node_idx` ON `knowledge_methodology_inventory_match_events` (`release_id`,`node_id`,`decision`,`recency_rank`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_inventory_match_events_inventory_idx` ON `knowledge_methodology_inventory_match_events` (`inventory_event_id`,`matched_at`);
--> statement-breakpoint
CREATE TABLE `knowledge_methodology_content_match_events` (
	`id` text PRIMARY KEY NOT NULL,
	`release_id` text NOT NULL,
	`content_id` text NOT NULL,
	`node_id` text NOT NULL,
	`match_type` text NOT NULL CHECK (`match_type` IN ('screened_manifest_topic_ref','screened_manifest_title','manual')),
	`confidence_bps` integer DEFAULT 0 NOT NULL CHECK (`confidence_bps` BETWEEN 0 AND 10000),
	`evidence_json` text DEFAULT '{}' NOT NULL CHECK (json_valid(`evidence_json`) AND json_type(`evidence_json`)='object'),
	`decision` text DEFAULT 'candidate' NOT NULL CHECK (`decision` IN ('candidate','approved','rejected')),
	`matcher_version` text NOT NULL CHECK (length(trim(`matcher_version`)) > 0),
	`matched_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`release_id`,`node_id`) REFERENCES `knowledge_graph_release_nodes`(`release_id`,`node_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`content_id`) REFERENCES `methodology_content_items`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_methodology_content_match_events_identity_uq` ON `knowledge_methodology_content_match_events` (`release_id`,`content_id`,`node_id`,`matcher_version`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_content_match_events_node_idx` ON `knowledge_methodology_content_match_events` (`release_id`,`node_id`,`decision`,`matched_at`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_content_match_events_content_idx` ON `knowledge_methodology_content_match_events` (`content_id`,`matched_at`);
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_inventory_match_events_no_update`
BEFORE UPDATE ON `knowledge_methodology_inventory_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_inventory_match_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_inventory_match_events_no_delete`
BEFORE DELETE ON `knowledge_methodology_inventory_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_inventory_match_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_content_match_events_no_update`
BEFORE UPDATE ON `knowledge_methodology_content_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_content_match_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_methodology_content_match_events_no_delete`
BEFORE DELETE ON `knowledge_methodology_content_match_events`
BEGIN SELECT RAISE(ABORT,'knowledge_methodology_content_match_events is append-only'); END;
