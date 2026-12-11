ALTER TABLE `methodology_content_targeting_events`
ADD COLUMN `detailed_labels_json` text DEFAULT '[]' NOT NULL
CHECK (json_valid(`detailed_labels_json`) AND json_type(`detailed_labels_json`)='array');
