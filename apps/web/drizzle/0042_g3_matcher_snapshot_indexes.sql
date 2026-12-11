CREATE INDEX `knowledge_methodology_inventory_match_events_snapshot_idx`
ON `knowledge_methodology_inventory_match_events`
(`release_id`,`matcher_version`,`inventory_event_id`,`node_id`);
--> statement-breakpoint
CREATE INDEX `knowledge_methodology_content_match_events_snapshot_idx`
ON `knowledge_methodology_content_match_events`
(`release_id`,`matcher_version`,`content_id`,`node_id`);
