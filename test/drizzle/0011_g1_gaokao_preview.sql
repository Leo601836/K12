UPDATE `platform_resources`
SET `availability` = 'preview',
    `updated_at` = unixepoch()
WHERE `id` = 'resource-g1-gaokao-math'
  AND `availability` = 'available';
