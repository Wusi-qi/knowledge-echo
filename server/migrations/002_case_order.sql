ALTER TABLE cases ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 1000;
UPDATE cases SET sort_order = CASE id
  WHEN 'cervical' THEN 10
  WHEN 'photography' THEN 20
  WHEN 'sleep' THEN 30
  ELSE 1000
END;
CREATE INDEX cases_sort_idx ON cases(public, sort_order, updated_at);
