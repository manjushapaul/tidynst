-- Articles are classified by category and subcategory; the independent cross-category topic tags are no longer used.
DROP TABLE IF EXISTS "guide_topics";
ALTER TABLE "guide_revisions" DROP COLUMN IF EXISTS "topic_ids";
DROP TABLE IF EXISTS "topics";
